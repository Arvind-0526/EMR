<?php
if (file_exists(__DIR__ . '/config.php')) {
    require_once __DIR__ . '/config.php';
} elseif (file_exists(__DIR__ . '/../config.php')) {
    require_once __DIR__ . '/../config.php';
} else {
    require_once 'config.php';
}

$pdo = getDbConnection();
$method = $_SERVER['REQUEST_METHOD'];
$action = $_GET['action'] ?? 'list';

if ($method === 'GET') {
    if ($action === 'list') {
        try {
            $categories = $pdo->query("SELECT * FROM service_categories ORDER BY id ASC")->fetchAll();
            $services = $pdo->query("SELECT * FROM services ORDER BY name ASC")->fetchAll();
            jsonResponse([
                'success' => true,
                'categories' => $categories,
                'services' => $services
            ]);
        } catch (Exception $e) {
            jsonResponse(['success' => false, 'error' => $e->getMessage()], 500);
        }
    }

    if ($action === 'price_history') {
        $serviceId = (int)($_GET['service_id'] ?? 0);
        if (!$serviceId) {
            jsonResponse(['success' => false, 'error' => 'Service ID is required'], 400);
        }
        try {
            $stmt = $pdo->prepare("SELECT * FROM service_prices WHERE service_id = :id ORDER BY effective_from DESC, id DESC");
            $stmt->execute([':id' => $serviceId]);
            $prices = $stmt->fetchAll();
            jsonResponse(['success' => true, 'prices' => $prices]);
        } catch (Exception $e) {
            jsonResponse(['success' => false, 'error' => $e->getMessage()], 500);
        }
    }
}

if ($method === 'POST') {
    $input = getJsonInput();

    if ($action === 'create_service') {
        $code = trim($input['serviceCode'] ?? '');
        $catId = (int)($input['categoryId'] ?? 1);
        $catCode = trim($input['categoryCode'] ?? 'consultation');
        $name = trim($input['name'] ?? '');
        $desc = trim($input['description'] ?? '');
        $unit = trim($input['unitLabel'] ?? 'per service');
        $reqOrder = !empty($input['requiresOrder']) ? 1 : 0;
        $price = (float)($input['initialPrice'] ?? 0);
        $currency = trim($input['currencyCode'] ?? 'INR');
        $actor = trim($input['createdBy'] ?? 'Admin');
        $reason = trim($input['changeReason'] ?? 'Initial service setup in catalogue');

        if (!$code || !$name) {
            jsonResponse(['success' => false, 'error' => 'Service code and name are required'], 400);
        }

        try {
            $pdo->beginTransaction();

            $stmt = $pdo->prepare("INSERT INTO services (service_code, category_id, category_code, name, description, unit_label, requires_order, is_active, current_price, currency_code, created_by, updated_by)
                                   VALUES (:code, :catId, :catCode, :name, :desc, :unit, :req, 1, :price, :curr, :actor, :actor)");
            $stmt->execute([
                ':code' => $code,
                ':catId' => $catId,
                ':catCode' => $catCode,
                ':name' => $name,
                ':desc' => $desc,
                ':unit' => $unit,
                ':req' => $reqOrder,
                ':price' => $price,
                ':curr' => $currency,
                ':actor' => $actor
            ]);
            $serviceId = $pdo->lastInsertId();

            // Insert initial price version
            $priceStmt = $pdo->prepare("INSERT INTO service_prices (service_id, service_code, service_name, price_amount, currency_code, effective_from, status, created_by, change_reason)
                                        VALUES (:sid, :code, :name, :price, :curr, CURDATE(), 'Active', :actor, :reason)");
            $priceStmt->execute([
                ':sid' => $serviceId,
                ':code' => $code,
                ':name' => $name,
                ':price' => $price,
                ':curr' => $currency,
                ':actor' => $actor,
                ':reason' => $reason
            ]);

            // Audit log
            $audit = $pdo->prepare("INSERT INTO audit_logs (actor_name, role, action, entity_type, entity_id, details, outcome)
                                    VALUES (:actor, 'Admin', 'Service Created', 'Service', :sid, :det, 'SUCCESS')");
            $audit->execute([
                ':actor' => $actor,
                ':sid' => (string)$serviceId,
                ':det' => "Created service $name ($code) with initial price $currency $price"
            ]);

            $pdo->commit();
            jsonResponse(['success' => true, 'id' => $serviceId, 'message' => 'Service created with initial pricing']);
        } catch (Exception $e) {
            $pdo->rollBack();
            jsonResponse(['success' => false, 'error' => $e->getMessage()], 500);
        }
    }

    if ($action === 'publish_price') {
        $serviceId = (int)($input['serviceId'] ?? 0);
        $newPrice = (float)($input['priceAmount'] ?? 0);
        $effectiveFrom = trim($input['effectiveFrom'] ?? date('Y-m-d'));
        $effectiveTo = !empty($input['effectiveTo']) ? trim($input['effectiveTo']) : null;
        $reason = trim($input['changeReason'] ?? '');
        $actor = trim($input['createdBy'] ?? 'Admin');
        $currency = trim($input['currencyCode'] ?? 'INR');

        if (!$serviceId || !$reason) {
            jsonResponse(['success' => false, 'error' => 'Service ID and mandatory change reason are required'], 400);
        }

        try {
            $pdo->beginTransaction();

            // Fetch service
            $svcStmt = $pdo->prepare("SELECT * FROM services WHERE id = :id");
            $svcStmt->execute([':id' => $serviceId]);
            $service = $svcStmt->fetch();

            if (!$service) {
                jsonResponse(['success' => false, 'error' => 'Service not found'], 404);
            }

            $oldPrice = $service['current_price'];

            // Supersede previous Active prices that started on or before effectiveFrom
            $supStmt = $pdo->prepare("UPDATE service_prices SET status = 'Superseded', effective_to = :eff
                                      WHERE service_id = :sid AND status = 'Active'");
            $supStmt->execute([
                ':eff' => $effectiveFrom,
                ':sid' => $serviceId
            ]);

            // Insert new price version
            $insStmt = $pdo->prepare("INSERT INTO service_prices (service_id, service_code, service_name, price_amount, currency_code, effective_from, effective_to, status, created_by, change_reason)
                                      VALUES (:sid, :code, :name, :price, :curr, :eff, :effTo, 'Active', :actor, :reason)");
            $insStmt->execute([
                ':sid' => $serviceId,
                ':code' => $service['service_code'],
                ':name' => $service['name'],
                ':price' => $newPrice,
                ':curr' => $currency,
                ':eff' => $effectiveFrom,
                ':effTo' => $effectiveTo,
                ':actor' => $actor,
                ':reason' => $reason
            ]);
            $priceVersionId = $pdo->lastInsertId();

            // Update current price on service
            $updService = $pdo->prepare("UPDATE services SET current_price = :price, updated_by = :actor, updated_at = NOW() WHERE id = :sid");
            $updService->execute([
                ':price' => $newPrice,
                ':actor' => $actor,
                ':sid' => $serviceId
            ]);

            // Audit record with before and after data
            $audit = $pdo->prepare("INSERT INTO audit_logs (actor_name, role, action, entity_type, entity_id, details, before_data, after_data, reason, outcome)
                                    VALUES (:actor, 'Admin', 'Price Published', 'Pricing', :sid, :det, :before, :after, :reason, 'SUCCESS')");
            $audit->execute([
                ':actor' => $actor,
                ':sid' => (string)$serviceId,
                ':det' => "Published new price for {$service['name']} ({$service['service_code']}) from $oldPrice to $newPrice",
                ':before' => json_encode(['price' => $oldPrice, 'currency' => $service['currency_code']]),
                ':after' => json_encode(['price' => $newPrice, 'currency' => $currency, 'effectiveFrom' => $effectiveFrom, 'priceVersionId' => $priceVersionId]),
                ':reason' => $reason
            ]);

            $pdo->commit();
            jsonResponse(['success' => true, 'message' => 'Price version published successfully', 'priceVersionId' => $priceVersionId]);
        } catch (Exception $e) {
            $pdo->rollBack();
            jsonResponse(['success' => false, 'error' => $e->getMessage()], 500);
        }
    }
}
