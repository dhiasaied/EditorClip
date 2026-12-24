/** Creates an element: h('button.chip', { onclick, disabled }, 'Label', child). */
export function h(selector, props = {}, ...children) {
    const [tag, ...classes] = selector.split('.');
    const node = document.createElement(tag || 'div');
    classes.length && (node.className = classes.join(' '));
    for (const [key, value] of Object.entries(props ?? {})) {
        if (value === undefined || value === null || value === false) {
            continue;
        }
        if (key === 'data') {
            Object.assign(node.dataset, value);
        } else if (key in node && key !== 'list' && key !== 'role') {
            node[key] = value;
        } else {
            node.setAttribute(key, value === true ? '' : value);
        }
    }
    node.append(...children.flat().filter((child) => child !== null && child !== undefined && child !== false));
    return node;
}

export function icon(name) {
    const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    svg.setAttribute('class', 'icon');
    svg.setAttribute('aria-hidden', 'true');
    const use = document.createElementNS('http://www.w3.org/2000/svg', 'use');
    use.setAttribute('href', `#i-${name}`);
    svg.append(use);
    return svg;
}

export const $ = (selector, root = document) => root.querySelector(selector);
export const $$ = (selector, root = document) => [...root.querySelectorAll(selector)];

/** Clicks and changes on any descendant that matches. */
export function delegate(root, type, selector, handler) {
    root.addEventListener(type, (event) => {
        const target = event.target.closest(selector);
        target && root.contains(target) && handler(target, event);
    });
}
