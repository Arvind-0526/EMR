# Hostinger Shared Hosting Deployment Guide: MediFlow EMR (PHP + MySQL + React)

Yes! This web application is **100% compatible and ready** for **Hostinger Shared Hosting** (Single, Premium, Business, or Cloud plans).

---

## 🌟 Architecture on Hostinger

* **Frontend:** React SPA built into HTML, JS, CSS (`dist/` directory) → uploaded to `public_html/`.
* **Backend:** Lightweight, fast PHP REST API (`backend/` directory) → uploaded to `public_html/api/`.
* **Database:** MySQL / MariaDB (12 tables) → imported via phpMyAdmin.
* **Routing:** Apache `.htaccess` (pre-configured) → routes all page refreshes to `index.html` while allowing `/api/` calls to execute in PHP.

---

## 🛠️ Step 1: Install Dependencies and Build on your Computer

### 1.1 Prerequisite: Make sure Node.js is installed
* If you haven't installed Node.js on your computer yet, download and install the **LTS version** from [https://nodejs.org](https://nodejs.org).
* To verify it is installed, open your Command Prompt (CMD) or PowerShell and run:
  ```bash
  node -v
  npm -v
  ```

### 1.2 Windows Folder Name Tip
* Make sure your project folder path does not contain special characters like `&` (e.g., avoid `Hospital & Clinic`). Rename the folder to something clean like `mediflow-emr` or `hospital-emr`. Windows command shells treat `&` as a command separator, which causes path parsing errors.

### 1.3 Install Project Dependencies (CRITICAL STEP)
Before running the build, install the dependencies:
```bash
npm install
```

### 1.4 Run the Build Command
Execute:
```bash
npm run build
```

### 1.5 What does this do?
* It runs Vite to compile and bundle all React & Tailwind TypeScript code.
* It generates a production-ready folder named **`dist`**.
* Inside `dist/`, you will find:
  * `index.html` (The main web app entry)
  * `.htaccess` (Apache URL rewrite rules)
  * `assets/` (Minified JS and CSS bundles)

---

## 🗄️ Step 2: Create MySQL Database in Hostinger hPanel

1. Log in to [Hostinger hPanel](https://hpanel.hostinger.com/).
2. Go to **Websites** → click **Manage** next to your domain.
3. In the sidebar or search bar, navigate to **Databases** → **MySQL Databases**.
4. Fill in the form:
   * **MySQL Database name:** e.g., `u123456789_mediflow`
   * **MySQL Username:** e.g., `u123456789_admin`
   * **Password:** Enter a strong password (copy/save this password!)
5. Click **Create**.
6. Note down the full Database Name, Username, and Password.

---

## 📥 Step 3: Import `database.sql` into phpMyAdmin

1. On the same **MySQL Databases** page in Hostinger, locate your newly created database.
2. Click the **Enter phpMyAdmin** button.
3. In phpMyAdmin, click the **Import** tab at the top.
4. Click **Choose File** (or Browse) and select the file:
   ```
   backend/database.sql
   ```
5. Click **Go** (or Import) at the bottom.
6. ✅ All 12 tables (`users`, `doctors`, `patients`, `vitals`, `consultations`, `diagnoses`, `prescriptions`, `lab_orders`, `audit_logs`, etc.) along with default seed accounts are created immediately.

---

## 📁 Step 4: Upload Files to Hostinger `public_html`

1. In Hostinger hPanel, go to **Files** → **File Manager** (access files for your website).
2. Open the **`public_html`** folder. If there is a default `default.php` file, you can delete it.

### A. Upload the Frontend Build
1. On your computer, open the **`dist`** folder.
2. Select all items inside `dist/` (`index.html`, `.htaccess`, and the `assets/` folder).
3. Zip them into a file (e.g. `dist.zip`).
4. In Hostinger File Manager, upload `dist.zip` into `public_html`.
5. Right-click `dist.zip` and click **Extract** (extract to current folder `public_html`).
6. You should now have:
   * `public_html/index.html`
   * `public_html/.htaccess`
   * `public_html/assets/`

### B. Upload the PHP Backend
1. Inside `public_html`, click **New Folder** and create a folder named **`api`**.
2. Open the newly created `public_html/api/` folder.
3. Upload all files from your local `backend/` folder into `public_html/api/`:
   * `config.php`
   * `.htaccess`
   * All PHP files from `backend/api/` (`health.php`, `auth.php`, `patients.php`, `doctors.php`, `vitals.php`, `consultation.php`, `pharmacy.php`, `lab.php`, `users.php`, `audit.php`).
4. (Optional) You can leave `database.sql` out or keep it backed up safely.

### C. Complete File Structure Inside Hostinger `public_html/`
Your **`public_html`** directory inside Hostinger File Manager should look EXACTLY like this:

```text
public_html/
│
├── .htaccess                     <-- Apache SPA rewrite rule (from dist/.htaccess)
├── index.html                    <-- React entry point (from dist/index.html)
│
├── assets/                       <-- Frontend bundles (from dist/assets/)
│   ├── index-xxxxxx.js
│   ├── index-xxxxxx.css
│   ├── vendor-xxxxxx.js
│   └── icons-xxxxxx.js
│
└── api/                          <-- PHP Backend folder
    ├── .htaccess                 <-- API headers & routing (from backend/.htaccess)
    ├── config.php                <-- Database credentials (from backend/config.php)
    ├── health.php                <-- API diagnostic check (from backend/api/health.php)
    ├── auth.php                  <-- Login & Password API (from backend/api/auth.php)
    ├── users.php                 <-- Staff users API (from backend/api/users.php)
    ├── doctors.php               <-- Doctor directory API (from backend/api/doctors.php)
    ├── patients.php              <-- Patients & triage API (from backend/api/patients.php)
    ├── vitals.php                <-- Vitals intake API (from backend/api/vitals.php)
    ├── consultation.php          <-- Doctor consultations (from backend/api/consultation.php)
    ├── pharmacy.php              <-- Prescription dispensing (from backend/api/pharmacy.php)
    ├── lab.php                   <-- Diagnostic lab orders (from backend/api/lab.php)
    └── audit.php                 <-- System audit trail (from backend/api/audit.php)
```

⚠️ **Crucial Rules:**
1. Do **NOT** upload a folder named `dist` inside `public_html`. Upload the **contents** of `dist` directly into `public_html`.
2. Do **NOT** nest folders like `public_html/api/backend/api/`. All `.php` files must sit directly inside `public_html/api/`.

---

## ⚙️ Step 5: Configure `config.php` with MySQL Credentials

1. In Hostinger File Manager, navigate to `public_html/api/config.php`.
2. Right-click `config.php` and click **Edit**.
3. Around lines 22–25, update your MySQL settings:
   ```php
   define('DB_HOST', 'localhost');                  // Keep 'localhost'
   define('DB_NAME', 'u123456789_mediflow');        // Your Hostinger Database Name
   define('DB_USER', 'u123456789_admin');           // Your Hostinger Database Username
   define('DB_PASS', 'YourActualPassword123');       // Your Hostinger Database Password
   ```
4. Click **Save** (in the top right of the file editor).

---

## ✅ Step 6: Verify and Test Your Deployment

### 1. Test the PHP + MySQL API:
Open your browser and visit:
```
https://yourdomain.com/api/health.php
```
You should see a clean JSON response:
```json
{
  "success": true,
  "status": "online",
  "message": "PHP + MySQL backend is functioning normally on Hostinger",
  "database": "u123456789_mediflow"
}
```

### 2. Test the Web App:
Visit:
```
https://yourdomain.com
```
* The web app will load instantly!
* The database badge in the header will connect to your live MySQL database.
* You can log in using default staff accounts:
  * **Admin:** `admin` / `admin123`
  * **Front Desk:** `frontdesk` / `front123`
  * **Nurse:** `nurse` / `nurse123`
  * **Doctor:** `doctor` / `doc123`
  * **Pharmacy:** `pharmacy` / `pharma123`
  * **Lab:** `lab` / `lab123`

---

## 💡 Troubleshooting & FAQ

* **Q: Error: `'vite' is not recognized as an internal or external command, operable program or batch file.`**
  * **Fix:** You ran `npm run build` before running `npm install`. Run `npm install` first in the project directory. If it still fails, check that Node.js is installed (`node -v`) and try `npx vite build`.
* **Q: When I refresh a page like `/doctor/dashboard`, I get a 404 error!**
  * **Fix:** Make sure the `.htaccess` file from `public/.htaccess` (or `dist/.htaccess`) was uploaded to `public_html/.htaccess`. On Hostinger, hidden files starting with a dot might need "Show Hidden Files" enabled in the File Manager settings.
* **Q: API returns "Database connection failed"**
  * **Fix:** Double check the database name, username, and password in `public_html/api/config.php`. In Hostinger, database names and usernames always include your account prefix (e.g. `u123456789_`).
* **Q: Can I use SSL (HTTPS)?**
  * **Yes:** In Hostinger hPanel, activate the free Let's Encrypt SSL with 1 click under **Security → SSL**.
