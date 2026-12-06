// The short message shown after an action.
function clearNotice() {
  clearTimeout(toastTimer);
  toast.classList.remove('show');
  toast.replaceChildren();
}

function showNotice(message, error = false, postLink = '', celebrate = true) {
  clearNotice();
  const illustration = document.createElement('span');
  illustration.className = 'notice-art';
  illustration.innerHTML = error ? icon('status-blocked') : celebrate ? savedMascot() : icon('status-success');
  const copy = document.createElement('p');
  const description = document.createElement('span');
  description.id = 'notice-message';
  description.textContent = message;
  copy.append(description);
  toast.classList.toggle('error', error);
  toast.classList.add('show');
  toast.append(illustration, copy);
  const dismiss = document.createElement('button');
  dismiss.type = 'button';
  dismiss.className = 'notice-close';
  dismiss.setAttribute('aria-label', 'ปิดข้อความแจ้งเตือน');
  dismiss.innerHTML = icon('close');
  dismiss.addEventListener('click', () => {
    app.querySelector('h1')?.focus();
    clearNotice();
  });
  if (!postLink) {
    toast.append(dismiss);
    toastTimer = setTimeout(clearNotice, 5200);
    return;
  }
  const anchor = document.createElement('a');
  anchor.href = postLink;
  anchor.textContent = 'ดูโพสต์';
  anchor.setAttribute('aria-describedby', description.id);
  anchor.addEventListener('click', async (event) => {
    if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    event.preventDefault();
    if (!state) {
      if (anchor.getAttribute('aria-busy') === 'true') return;
      anchor.setAttribute('aria-busy', 'true');
      location.hash = postLink;
      const refreshed = await refresh(true);
      anchor.removeAttribute('aria-busy');
      if (!refreshed) return;
    } else if (location.hash === postLink) app.querySelector('h1')?.focus();
    else location.hash = postLink;
    if (anchor.isConnected) clearNotice();
  });
  copy.append(' ', anchor);
  toast.append(dismiss);
  anchor.focus();
}
