/* ============================================================
   CodeVent Labs — certificate page (certificate.html?id=…)

   A certificate is made on admin.html (the site owner) or on
   teacher.html (the student's teacher). This page reads it from the
   public certificate route and shows it, ready to print or save.
   ============================================================ */

const loadingEl = document.getElementById('certLoading');
const errorEl = document.getElementById('certError');
const paperEl = document.getElementById('certPaper');
const actionsEl = document.getElementById('certActions');
const nameEl = document.getElementById('certName');
const teacherItem = document.getElementById('certTeacherItem');
const teacherEl = document.getElementById('certTeacher');
const dateEl = document.getElementById('certDate');
const idEl = document.getElementById('certId');
const printBtn = document.getElementById('certPrint');

function formatDay(timestamp) {
    if (!timestamp) return '—';
    try {
        return new Date(timestamp).toLocaleDateString(undefined, {
            month: 'long', day: 'numeric', year: 'numeric',
        });
    } catch {
        return '—';
    }
}

function showError(message) {
    loadingEl.hidden = true;
    paperEl.classList.add('hidden');
    actionsEl.hidden = true;
    errorEl.textContent = message;
    errorEl.hidden = false;
}

function showCertificate(cert) {
    nameEl.textContent = cert.learnerName || 'Learner';
    dateEl.textContent = formatDay(cert.createdAt);
    idEl.textContent = cert.id || '—';
    if (cert.teacherName) {
        teacherEl.textContent = cert.teacherName;
        teacherItem.hidden = false;
    } else {
        teacherItem.hidden = true;
    }
    document.title = 'Certificate for ' + (cert.learnerName || 'Learner') + ' | CodeVent Labs';
    loadingEl.hidden = true;
    errorEl.hidden = true;
    paperEl.classList.remove('hidden');
    actionsEl.hidden = false;
}

async function load() {
    hydrateIcons();
    const params = new URLSearchParams(location.search);
    const id = (params.get('id') || '').trim();
    if (!id) {
        showError('No certificate was picked. Open one from your account page, or ask your teacher or the site owner.');
        return;
    }
    try {
        const data = await CLOUD.certificate(id);
        if (!data.certificate) {
            showError('That certificate does not exist.');
            return;
        }
        showCertificate(data.certificate);
    } catch (err) {
        showError(err.message || 'Could not load that certificate.');
    }
}

printBtn.addEventListener('click', () => window.print());

load();
