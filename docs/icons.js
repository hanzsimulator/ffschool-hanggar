const symbols={
 calc:'<rect x="4" y="2" width="16" height="20" rx="3"/><path d="M8 6.5h8M8 11h.2M12 11h.2M16 11h.2M8 14.5h.2M12 14.5h.2M16 14.5V18M8 18h.2M12 18h.2"/>',
 trophy:'<path d="M7 3h10v6a5 5 0 1 1-10 0V3ZM7 5H3v2a5 5 0 0 0 5 5m9-7h4v2a5 5 0 0 1-5 5m-4 2v3c0 2-1 3-3 4m3-4c0 2 1 3 3 4m-8 0h10"/>',
 clock:'<path d="M3 10a9 9 0 1 1 .5 6M3 4v6h5m4-3v5l3.5 2"/>',
 book:'<path d="M12 6c-3-2-6-2.7-10-1.3V20c4-1.4 7-.7 10 1 3-1.7 6-2.4 10-1V4.7C18 3.3 15 4 12 6Zm0 0v15"/>',
 users:'<circle cx="9" cy="8" r="3.6"/><path d="M2 20v-1c0-6 14-6 14 0v1M16 4.5c4 .6 4 6.4 0 7M18 15c3 1 4 2 4 5"/>',
 file:'<path d="M13 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V9l-7-7Zm0 0v7h7m-8 9v-6m-3 3 3-3 3 3"/>',
 info:'<circle cx="12" cy="12" r="9.5"/><path d="M12 16v-5m0-3v-.1"/>',
 x:'<path d="m6 6 12 12M6 18 18 6"/>',plus:'<path d="M12 4v16M4 12h16"/>',
 scan:'<path d="M3 9V5a2 2 0 0 1 2-2h4m6 0h4a2 2 0 0 1 2 2v4m0 6v4a2 2 0 0 1-2 2h-4m-6 0H5a2 2 0 0 1-2-2v-4M3 12h18"/>',
 sparkles:'<path d="M10 3c1.5 7.3 1.8 7.7 8.5 9.5C11.8 14 11.5 15 10 22 8.3 15 8 14 1.5 12.5 8 11 8.3 10 10 3Zm9-2v6m3-3h-6M4 3v3m-1.5-1.5h3"/>',
 pen:'<path d="m4 15-1 5 5-1 12-12q1.5-1.5 0-3l-1-1q-1.5-1.5-3 0L4 15ZM14 5l4 4M12 21h9"/>',
 save:'<path d="M7 19H6a5 5 0 0 1-1-9.9A7 7 0 0 1 18.6 8 5.5 5.5 0 0 1 18 19h-1M8.8 13.5l2.1 2.1 4.6-4.6"/>',
 play:'<circle cx="12" cy="12" r="9.5"/><path d="m10 8 6 4-6 4z" fill="currentColor" stroke-width="1"/>',
 reset:'<path d="M3 10a9 9 0 1 1 .5 6M3 4v6h5"/>',
 download:'<path d="M12 3v12m-5-5 5 5 5-5M4 15v4q0 2 2 2h12q2 0 2-2v-4"/>',
 check:'<path d="m4 12 5 5L20 6"/>',
 trash:'<path d="M3 6h18m-13 0V3h8v3M5 6l1 14q0 1 1 1h10q1 0 1-1l1-14m-9 4v7m4-7v7"/>',
 zoom:'<circle cx="10.5" cy="10.5" r="7"/><path d="m16 16 5 5M7 10.5h7M10.5 7v7"/>'
};
window.icon=id=>'<svg aria-hidden="true" viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round">'+symbols[id]+'</svg>';
document.querySelectorAll('[data-icon]').forEach(node=>node.innerHTML=window.icon(node.dataset.icon));
