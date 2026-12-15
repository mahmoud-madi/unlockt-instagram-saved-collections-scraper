/**
 * Unlockt Setup Guide - Client Script
 * Developed by: Mahmoud Madi | VOXO Labs (@voxolabs.ai)
 */

function copyText(elementId, btn) {
    const textEl = document.getElementById(elementId);
    if (!textEl) return;

    const text = textEl.textContent.trim();
    navigator.clipboard.writeText(text).then(() => {
        const originalHtml = btn.innerHTML;
        btn.classList.add('copied');
        btn.innerHTML = `
            <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><polyline points="20 6 9 17 4 12"></polyline></svg>
            <span>Copied!</span>
        `;
        setTimeout(() => {
            btn.classList.remove('copied');
            btn.innerHTML = originalHtml;
        }, 2000);
    }).catch(err => {
        console.error('Failed to copy:', err);
    });
}

// Expose copyText globally
window.copyText = copyText;

async function checkServerStatus() {
    const banner = document.getElementById('statusBanner');
    const title = document.getElementById('statusTitle');
    const desc = document.getElementById('statusDesc');
    const launchBtn = document.getElementById('launchBtn');

    try {
        const response = await fetch('http://localhost:3000/api/health', { method: 'GET', cache: 'no-store' });
        if (response.ok) {
            const data = await response.json();
            if (data.status === 'ok') {
                banner.className = 'status-banner online';
                title.textContent = '🟢 Server Online & Ready';
                desc.textContent = 'Dashboard is active at http://localhost:3000';
                launchBtn.classList.remove('disabled');
                launchBtn.removeAttribute('disabled');
                return true;
            }
        }
        throw new Error('Server not ready');
    } catch (e) {
        banner.className = 'status-banner offline';
        title.textContent = '🔴 Server Offline (Not Started)';
        desc.innerHTML = 'Run <code style="color: #38bdf8; background: rgba(0,0,0,0.4); padding: 1px 5px; border-radius: 4px;">npm start</code> in terminal to start the dashboard';
        launchBtn.classList.add('disabled');
        return false;
    }
}

// Initial check & auto polling
document.addEventListener('DOMContentLoaded', () => {
    checkServerStatus();
    setInterval(checkServerStatus, 2500);
});