export const $ = (id) => document.getElementById(id);

export function element(tag, properties, ...children) {
  const node = Object.assign(document.createElement(tag), properties);
  node.append(...children);
  return node;
}

export const friendlyError = (friendly) => Object.assign(new Error(friendly), { friendly });

// Muestra cada aviso al lado de su campo (`prefix-campo`, `error-prefix-campo`)
// y lo saca cuando se corrige.
export function formErrors(prefix, fields) {
  const set = (field, message = '') => {
    $(`error-${prefix}-${field}`).textContent = message;
    $(`${prefix}-${field}`).setAttribute('aria-invalid', String(Boolean(message)));
  };
  for (const field of fields) $(`${prefix}-${field}`).addEventListener('input', () => set(field));
  return (errors = {}) => {
    for (const field of fields) set(field, errors[field]);
    const first = fields.find((field) => errors[field]);
    if (first) $(`${prefix}-${first}`).focus();
  };
}

export async function copyText(button, text) {
  const label = button.dataset.label ??= button.textContent;
  try {
    await navigator.clipboard.writeText(text);
    button.textContent = 'Copiado';
  } catch {
    button.textContent = 'No se pudo copiar';
  }
  setTimeout(() => { button.textContent = label; }, 2000);
}

export const whatsappShare = (text, phone = '') => `https://wa.me/${phone}?text=${encodeURIComponent(text)}`;

export const setOptions = (select, options, empty) => select.replaceChildren(
  ...(empty === undefined ? [] : [new Option(empty, '')]), ...options.map(([value, label]) => new Option(label, value)),
);

export const localToday = (daysAgo = 0) => {
  const date = new Date();
  date.setDate(date.getDate() - daysAgo);
  return [date.getFullYear(), date.getMonth() + 1, date.getDate()].map((n) => String(n).padStart(2, '0')).join('-');
};

// El celu solo deja abrir "Compartir" con un toque: por eso se arma primero el
// PDF y después se ofrecen los botones.
export function showPdf(container, blob, name) {
  if (container.dataset.url) URL.revokeObjectURL(container.dataset.url);
  const url = container.dataset.url = URL.createObjectURL(blob);
  const file = new File([blob], `${name}.pdf`, { type: 'application/pdf' });
  const buttons = [element('a', { className: 'button secondary', href: url, download: file.name, textContent: 'Descargar PDF' })];
  if (navigator.canShare?.({ files: [file] })) {
    const share = element('button', { type: 'button', textContent: 'Compartir PDF' });
    share.addEventListener('click', () => navigator.share({ files: [file] }).catch(() => {}));
    buttons.unshift(share);
  }
  container.replaceChildren(...buttons);
  buttons[0].focus();
}
