import React, { useState } from 'react';
import {
  X,
  Server,
  Database,
  Terminal,
  UploadCloud,
  CheckCircle2,
  AlertCircle,
  Copy,
  ExternalLink,
  RefreshCw,
  FolderTree,
  FileCode,
  ShieldCheck,
  Zap,
} from 'lucide-react';
import { useEMR } from '../../store/emrContext';
import { checkBackendHealth } from '../../services/api';

interface HostingerHostingGuideModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export const HostingerHostingGuideModal: React.FC<HostingerHostingGuideModalProps> = ({
  isOpen,
  onClose,
}) => {
  const [activeTab, setActiveTab] = useState<'overview' | 'build' | 'mysql' | 'upload' | 'test'>('overview');
  const [copiedCode, setCopiedCode] = useState<string | null>(null);
  const [testingHealth, setTestingHealth] = useState(false);
  const [healthResult, setHealthResult] = useState<any>(null);

  const { backendStatus, checkBackendStatus } = useEMR();

  if (!isOpen) return null;

  const handleCopy = (text: string, id: string) => {
    navigator.clipboard.writeText(text);
    setCopiedCode(id);
    setTimeout(() => setCopiedCode(null), 2000);
  };

  const handleTestBackend = async () => {
    setTestingHealth(true);
    setHealthResult(null);
    try {
      const res = await checkBackendHealth();
      setHealthResult(res);
      await checkBackendStatus();
    } catch (err: any) {
      setHealthResult({ success: false, error: err.message });
    } finally {
      setTestingHealth(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 overflow-y-auto bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
      <div className="bg-white rounded-xl shadow-2xl max-w-4xl w-full border border-slate-200 overflow-hidden flex flex-col max-h-[92vh] animate-in fade-in zoom-in-95 duration-150">
        {/* Header */}
        <div className="px-6 py-4 bg-gradient-to-r from-emerald-800 via-teal-800 to-slate-900 text-white flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-lg bg-white/10 flex items-center justify-center border border-white/20">
              <Server className="w-5 h-5 text-emerald-200" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h3 className="font-bold text-lg text-white">Hostinger Shared Hosting Guide (PHP & MySQL)</h3>
                <span className="text-[11px] font-semibold px-2 py-0.5 rounded bg-emerald-500/30 text-emerald-200 border border-emerald-400/30">
                  Ready for Production
                </span>
              </div>
              <p className="text-xs text-emerald-200">
                Step-by-step instructions: Build frontend, configure MySQL, upload PHP backend, and deploy to Hostinger
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 text-emerald-200 hover:text-white hover:bg-white/10 rounded-lg transition-colors"
            title="Close guide"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Tab Navigation */}
        <div className="px-6 pt-3 bg-slate-50 border-b border-slate-200 flex flex-wrap gap-2">
          {[
            { id: 'overview', label: '1. Is it Possible & Overview', icon: Zap },
            { id: 'build', label: '2. npm run build Step', icon: Terminal },
            { id: 'mysql', label: '3. Hostinger MySQL & phpMyAdmin', icon: Database },
            { id: 'upload', label: '4. File Upload (public_html)', icon: UploadCloud },
            { id: 'test', label: '5. Connection Test & Verify', icon: RefreshCw },
          ].map((tab) => {
            const Icon = tab.icon;
            const isActive = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                onClick={() => setActiveTab(tab.id as any)}
                className={`pb-3 px-3 text-xs font-bold border-b-2 flex items-center gap-1.5 transition-colors ${
                  isActive
                    ? 'border-emerald-600 text-emerald-700'
                    : 'border-transparent text-slate-500 hover:text-slate-800'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                <span>{tab.label}</span>
              </button>
            );
          })}
        </div>

        {/* Content Body */}
        <div className="p-6 overflow-y-auto space-y-5 text-slate-700 text-xs leading-relaxed">
          {/* TAB 1: Is it possible & Overview */}
          {activeTab === 'overview' && (
            <div className="space-y-4">
              <div className="p-4 bg-emerald-50 border border-emerald-200 rounded-lg flex items-start gap-3">
                <CheckCircle2 className="w-5 h-5 text-emerald-700 shrink-0 mt-0.5" />
                <div>
                  <h4 className="font-bold text-sm text-emerald-950 mb-1">
                    YES, THIS IS 100% POSSIBLE ON HOSTINGER SHARED HOSTING!
                  </h4>
                  <p className="text-emerald-800">
                    Hostinger shared hosting (Premium, Business, or Cloud plans) includes standard Apache web servers, PHP 8.x, and MySQL/MariaDB with phpMyAdmin.
                    Because our app uses a <strong>React Single Page Application (SPA)</strong> for the frontend and a <strong>lightweight PHP REST API + MySQL</strong> for the backend, it runs flawlessly on Hostinger without needing any expensive VPS or Node.js server!
                  </p>
                </div>
              </div>

              <div className="border border-slate-200 rounded-lg p-4 bg-slate-50">
                <h5 className="font-bold text-slate-900 text-sm mb-2 flex items-center gap-2">
                  <FolderTree className="w-4 h-4 text-emerald-600" />
                  <span>How the Application is Structured for Hostinger</span>
                </h5>
                <p className="text-slate-600 mb-3">
                  On Hostinger, everything lives inside the <code>public_html</code> folder:
                </p>

                <div className="bg-slate-900 text-emerald-300 font-mono p-3.5 rounded text-[11px] overflow-x-auto space-y-1">
                  <div>public_html/                  ← Your Hostinger Web Root</div>
                  <div>├── index.html                ← Built React HTML entry point</div>
                  <div>├── .htaccess                 ← Redirects all SPA routes to index.html</div>
                  <div>├── assets/                   ← Compiled JS, CSS, and icons (from npm run build)</div>
                  <div>└── api/                      ← Your PHP backend (copied from /backend)</div>
                  <div>    ├── config.php            ← MySQL host, database name, user, password</div>
                  <div>    ├── .htaccess             ← Enables CORS and Apache rewrite rules</div>
                  <div>    ├── health.php            ← Database connection tester</div>
                  <div>    ├── auth.php              ← Login & security</div>
                  <div>    ├── patients.php          ← Patient intake & queue</div>
                  <div>    ├── doctors.php           ← Doctor directory</div>
                  <div>    ├── vitals.php            ← Nurse triage vitals</div>
                  <div>    ├── consultation.php      ← Doctor consultation & ICD-10</div>
                  <div>    ├── pharmacy.php          ← Medication dispensing</div>
                  <div>    └── lab.php               ← Diagnostic pathology tests</div>
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                <div className="p-3 bg-white border border-slate-200 rounded-lg">
                  <div className="font-bold text-slate-900 mb-1 flex items-center gap-1.5 text-xs">
                    <Zap className="w-3.5 h-3.5 text-blue-600" />
                    <span>Cost-Effective</span>
                  </div>
                  <p className="text-[11px] text-slate-500">
                    Runs on regular Hostinger shared hosting starting at $2–$3/month with no extra server costs.
                  </p>
                </div>

                <div className="p-3 bg-white border border-slate-200 rounded-lg">
                  <div className="font-bold text-slate-900 mb-1 flex items-center gap-1.5 text-xs">
                    <Database className="w-3.5 h-3.5 text-emerald-600" />
                    <span>Native MySQL Support</span>
                  </div>
                  <p className="text-[11px] text-slate-500">
                    Managed via Hostinger's built-in phpMyAdmin with automatic daily/weekly backups.
                  </p>
                </div>

                <div className="p-3 bg-white border border-slate-200 rounded-lg">
                  <div className="font-bold text-slate-900 mb-1 flex items-center gap-1.5 text-xs">
                    <ShieldCheck className="w-3.5 h-3.5 text-purple-600" />
                    <span>Clean Offline Fallback</span>
                  </div>
                  <p className="text-[11px] text-slate-500">
                    The app continues working in offline / local browser storage if the database is temporarily unreachable.
                  </p>
                </div>
              </div>
            </div>
          )}

          {/* TAB 2: npm run build */}
          {activeTab === 'build' && (
            <div className="space-y-4">
              <div className="p-4 bg-slate-50 border border-slate-200 rounded-lg">
                <h4 className="font-bold text-sm text-slate-900 mb-1">
                  What is <code>npm run build</code> and how to run it?
                </h4>
                <p className="text-slate-600">
                  During development, your code is written in React, TypeScript (.tsx), and modern Tailwind CSS. Browsers cannot execute raw TypeScript files directly. The command <code>npm run build</code> invokes <strong>Vite</strong> to bundle, minify, and compile all your code into pure standard HTML, CSS, and JavaScript files placed in a folder named <strong><code>dist</code></strong>.
                </p>
              </div>

              <div className="space-y-2">
                <div className="font-bold text-slate-800 text-xs">Step 1: Open your Terminal / Command Prompt</div>
                <p className="text-slate-600">
                  Open terminal inside your project directory (in VS Code press <kbd className="bg-slate-200 px-1 py-0.5 rounded text-[11px]">Ctrl + `</kbd> or on Mac <kbd className="bg-slate-200 px-1 py-0.5 rounded text-[11px]">Cmd + `</kbd>).
                </p>

                <div className="bg-slate-900 text-slate-100 p-3 rounded font-mono text-xs flex items-center justify-between">
                  <span>npm run build</span>
                  <button
                    onClick={() => handleCopy('npm run build', 'cmd-build')}
                    className="p-1 hover:bg-slate-800 rounded text-slate-400 hover:text-white"
                    title="Copy command"
                  >
                    {copiedCode === 'cmd-build' ? <CheckCircle2 className="w-4 h-4 text-emerald-400" /> : <Copy className="w-4 h-4" />}
                  </button>
                </div>
              </div>

              <div className="space-y-2">
                <div className="font-bold text-slate-800 text-xs">Step 2: Inspect the generated <code>dist/</code> folder</div>
                <p className="text-slate-600">
                  After running the command, you will see a newly created <code>dist/</code> folder containing:
                </p>
                <ul className="list-disc list-inside space-y-1 text-slate-600 pl-2">
                  <li><strong><code>index.html</code></strong> — The single page application entry file.</li>
                  <li><strong><code>.htaccess</code></strong> — The Apache routing rule (already configured in <code>public/.htaccess</code>).</li>
                  <li><strong><code>assets/</code></strong> — Compressed JavaScript and CSS bundles (e.g. <code>index-B3...js</code>).</li>
                </ul>
              </div>

              <div className="p-3 bg-blue-50 border border-blue-200 rounded-lg text-blue-900">
                <strong>Important:</strong> You upload the <em>contents</em> of the <code>dist/</code> folder (not the word "dist" itself) into Hostinger's <code>public_html</code>!
              </div>
            </div>
          )}

          {/* TAB 3: MySQL & phpMyAdmin */}
          {activeTab === 'mysql' && (
            <div className="space-y-4">
              <div className="p-4 bg-slate-50 border border-slate-200 rounded-lg">
                <h4 className="font-bold text-sm text-slate-900 mb-1">
                  How to create MySQL Database in Hostinger hPanel
                </h4>
                <p className="text-slate-600">
                  Follow these 4 simple steps inside your Hostinger dashboard (hPanel):
                </p>
              </div>

              <div className="space-y-3">
                <div className="p-3 bg-white border border-slate-200 rounded-lg">
                  <div className="font-bold text-slate-900 mb-1 flex items-center gap-2">
                    <span className="w-5 h-5 rounded-full bg-emerald-100 text-emerald-800 font-bold text-[10px] flex items-center justify-center">1</span>
                    <span>Go to Databases in Hostinger</span>
                  </div>
                  <p className="text-slate-600 pl-7">
                    Log in to <strong>Hostinger hPanel</strong> → Select your hosting plan → Navigate to <strong>Databases → MySQL Databases</strong>.
                  </p>
                </div>

                <div className="p-3 bg-white border border-slate-200 rounded-lg">
                  <div className="font-bold text-slate-900 mb-1 flex items-center gap-2">
                    <span className="w-5 h-5 rounded-full bg-emerald-100 text-emerald-800 font-bold text-[10px] flex items-center justify-center">2</span>
                    <span>Create New MySQL Database</span>
                  </div>
                  <div className="pl-7 text-slate-600 space-y-1">
                    <p>Enter the following fields:</p>
                    <ul className="list-disc list-inside pl-2">
                      <li><strong>MySQL Database name:</strong> e.g., <code>u123456789_mediflow</code></li>
                      <li><strong>MySQL Username:</strong> e.g., <code>u123456789_admin</code></li>
                      <li><strong>Password:</strong> Enter a strong password (and write it down!)</li>
                    </ul>
                    <p className="text-emerald-700 font-semibold mt-1">Click "Create" button.</p>
                  </div>
                </div>

                <div className="p-3 bg-white border border-slate-200 rounded-lg">
                  <div className="font-bold text-slate-900 mb-1 flex items-center gap-2">
                    <span className="w-5 h-5 rounded-full bg-emerald-100 text-emerald-800 font-bold text-[10px] flex items-center justify-center">3</span>
                    <span>Open phpMyAdmin & Import database.sql</span>
                  </div>
                  <div className="pl-7 text-slate-600 space-y-1">
                    <p>In the list of databases, click the <strong>Enter phpMyAdmin</strong> button next to your database.</p>
                    <p>Inside phpMyAdmin:</p>
                    <ol className="list-decimal list-inside pl-2">
                      <li>Click the <strong>Import</strong> tab at the top.</li>
                      <li>Click <strong>Choose File</strong> and select <code>backend/database.sql</code> from this project.</li>
                      <li>Click <strong>Go</strong> at the bottom.</li>
                    </ol>
                    <p className="text-emerald-700 font-bold">All 12 tables and seed accounts are now created!</p>
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* TAB 4: File Upload (public_html) */}
          {activeTab === 'upload' && (
            <div className="space-y-4">
              <div className="p-4 bg-slate-50 border border-slate-200 rounded-lg">
                <h4 className="font-bold text-sm text-slate-900 mb-1">
                  Uploading files using Hostinger File Manager
                </h4>
                <p className="text-slate-600">
                  In Hostinger hPanel, click <strong>Files → File Manager</strong> → open the <strong><code>public_html</code></strong> folder.
                </p>
              </div>

              <div className="space-y-3">
                <div className="p-3 bg-white border border-slate-200 rounded-lg">
                  <div className="font-bold text-slate-900 mb-1">Step A: Upload React Build (from dist/)</div>
                  <p className="text-slate-600">
                    Zip the contents of your local <code>dist/</code> folder into a zip file (e.g. <code>dist.zip</code>), upload it directly into <code>public_html</code>, and click <strong>Extract</strong>.
                    You will now have <code>index.html</code>, <code>.htaccess</code>, and <code>assets/</code> directly in <code>public_html</code>.
                  </p>
                </div>

                <div className="p-3 bg-white border border-slate-200 rounded-lg">
                  <div className="font-bold text-slate-900 mb-1">Step B: Upload Backend to public_html/api/</div>
                  <p className="text-slate-600">
                    Inside <code>public_html</code>, create a new folder named <strong><code>api</code></strong>.
                    Upload the contents of the <code>backend/</code> folder into this <code>api/</code> directory:
                    (i.e., <code>config.php</code>, <code>.htaccess</code>, and all PHP files inside <code>api/</code>).
                  </p>
                </div>

                <div className="p-3 bg-white border border-slate-200 rounded-lg">
                  <div className="font-bold text-slate-900 mb-1">Step C: Edit config.php in Hostinger File Manager</div>
                  <p className="text-slate-600 mb-2">
                    Right click <code>public_html/api/config.php</code> in Hostinger File Manager and click <strong>Edit</strong>.
                    Update lines 22–25 with your Hostinger database details:
                  </p>

                  <div className="bg-slate-900 text-emerald-300 font-mono p-3 rounded text-[11px] space-y-1">
                    <div>define('DB_HOST', 'localhost'); // Keep localhost</div>
                    <div>define('DB_NAME', 'u123456789_mediflow'); // Your Hostinger DB Name</div>
                    <div>define('DB_USER', 'u123456789_admin');    // Your Hostinger DB User</div>
                    <div>define('DB_PASS', 'YourSecretPassword');  // Your Hostinger DB Password</div>
                  </div>
                  <p className="text-slate-500 text-[11px] mt-1">Click Save & Close.</p>
                </div>

                <div className="p-3 bg-white border border-slate-200 rounded-lg">
                  <div className="font-bold text-slate-900 mb-1">Expected File Tree in Hostinger File Manager</div>
                  <pre className="bg-slate-900 text-slate-200 p-3 rounded font-mono text-[11px] leading-relaxed overflow-x-auto">
{`public_html/
├── .htaccess             (from dist/.htaccess)
├── index.html            (from dist/index.html)
├── assets/               (from dist/assets/)
│   ├── index-xxxx.js
│   └── index-xxxx.css
└── api/                  (folder created in public_html)
    ├── .htaccess         (from backend/.htaccess)
    ├── config.php        (from backend/config.php)
    ├── health.php        (from backend/api/health.php)
    ├── auth.php          (from backend/api/auth.php)
    ├── users.php         (from backend/api/users.php)
    ├── doctors.php       (from backend/api/doctors.php)
    ├── patients.php      (from backend/api/patients.php)
    ├── vitals.php        (from backend/api/vitals.php)
    ├── consultation.php  (from backend/api/consultation.php)
    ├── pharmacy.php      (from backend/api/pharmacy.php)
    ├── lab.php           (from backend/api/lab.php)
    └── audit.php         (from backend/api/audit.php)`}
                  </pre>
                </div>
              </div>
            </div>
          )}

          {/* TAB 5: Connection Test & Verify */}
          {activeTab === 'test' && (
            <div className="space-y-4">
              <div className="p-4 bg-slate-50 border border-slate-200 rounded-lg">
                <h4 className="font-bold text-sm text-slate-900 mb-1">
                  Live PHP + MySQL Connection Diagnostic
                </h4>
                <p className="text-slate-600">
                  You can test the connectivity to your backend API right here:
                </p>
              </div>

              <div className="flex items-center gap-3 p-3 bg-white border border-slate-200 rounded-lg">
                <div className="flex-1">
                  <div className="text-xs font-bold text-slate-800">Current App Backend Status:</div>
                  <div className="flex items-center gap-2 mt-1">
                    <span
                      className={`inline-block w-2.5 h-2.5 rounded-full ${
                        backendStatus === 'connected' ? 'bg-emerald-500' : 'bg-amber-500'
                      }`}
                    />
                    <span className="font-bold uppercase text-[11px]">
                      {backendStatus === 'connected' ? 'Connected to PHP + MySQL' : 'Operating in Standalone / Local Mode'}
                    </span>
                  </div>
                </div>

                <button
                  onClick={handleTestBackend}
                  disabled={testingHealth}
                  className="px-3 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white font-bold rounded flex items-center gap-1.5 transition-colors disabled:opacity-50"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${testingHealth ? 'animate-spin' : ''}`} />
                  <span>Test Connection Now</span>
                </button>
              </div>

              {healthResult && (
                <div
                  className={`p-3.5 rounded-lg border text-xs ${
                    healthResult.success
                      ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
                      : 'bg-amber-50 border-amber-200 text-amber-900'
                  }`}
                >
                  <div className="font-bold mb-1">
                    {healthResult.success ? 'Backend Response: SUCCESS' : 'Backend Response: Notice'}
                  </div>
                  <pre className="font-mono text-[11px] overflow-x-auto whitespace-pre-wrap bg-white/60 p-2 rounded border border-slate-200/50">
                    {JSON.stringify(healthResult, null, 2)}
                  </pre>
                  {!healthResult.success && (
                    <p className="mt-2 text-[11px] text-amber-800">
                      If running inside the AI Studio preview window, PHP is not executing locally. Once uploaded to Hostinger, clicking this button on your live domain will return <code>online</code> with your live MySQL stats!
                    </p>
                  )}
                </div>
              )}

              <div className="p-3 bg-slate-50 border border-slate-200 rounded-lg">
                <div className="font-bold text-slate-800 text-xs mb-1">Testing URL directly in your Browser:</div>
                <p className="text-slate-600">
                  After uploading to Hostinger, you can directly visit:
                </p>
                <div className="bg-slate-100 px-2 py-1 rounded font-mono text-[11px] text-blue-700 mt-1">
                  https://yourdomain.com/api/health.php
                </div>
                <p className="text-slate-500 text-[11px] mt-1">
                  If it outputs <code>"status": "online"</code> in JSON, your Hostinger backend and MySQL database are 100% operational!
                </p>
              </div>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="px-6 py-3 bg-slate-100 border-t border-slate-200 flex items-center justify-between text-xs">
          <div className="text-slate-500 flex items-center gap-1.5">
            <CheckCircle2 className="w-4 h-4 text-emerald-600" />
            <span>Files ready in /backend (PHP + MySQL) and /public (.htaccess)</span>
          </div>
          <button
            onClick={onClose}
            className="px-4 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white font-bold rounded shadow-xs transition-colors"
          >
            Done
          </button>
        </div>
      </div>
    </div>
  );
};
