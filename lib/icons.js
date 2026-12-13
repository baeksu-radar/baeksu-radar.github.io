export const icon = (name, size = 18) => {
  const paths = {
    copy: '<rect x="8" y="8" width="13" height="13" rx="3"/><path d="M15 5a2 2 0 0 0-2-2H6a3 3 0 0 0-3 3v7a2 2 0 0 0 2 2"/>',
    home: '<path d="M3 10.6 12 3l9 7.6v9a1.4 1.4 0 0 1-1.4 1.4H15v-7H9v7H4.4A1.4 1.4 0 0 1 3 19.6Z"/>',
    star: '<path d="m12 2 3 6.6 7 1-5.1 5 1.2 7-6.1-3.4-6.1 3.4 1.2-7L2 9.6l7-1Z"/>',
    gift: '<path d="M3 9h18v4H3zM5 13v8h14v-8M12 9v12M12 9C4 9 4 3 7 3S12 6 12 9C12 6 14 3 17 3S20 9 12 9"/>',
    bag: '<path d="M4 7.5h16l1 13H3zM8 10V6a4 4 0 0 1 8 0v4"/>',
    user: '<circle cx="12" cy="8" r="4"/><path d="M4 21v-1a7 6 0 0 1 7-6h2a7 6 0 0 1 7 6v1"/>',
    bell: '<path d="M4 17h16l-2-3V9a6 6 0 0 0-12 0v5zM10 20q2 2 4 0"/>',
    arrow: '<path d="m9 5 7 7-7 7"/>',
    close: '<path d="m6 6 12 12M18 6 6 18"/>',
    check: '<path d="m4 12 5 5L20 6"/>',
    link: '<path d="M9 15 15 9M11 5l1-1a5.6 5.6 0 0 1 8 8l-2 2M6 10l-2 2a5.6 5.6 0 0 0 8 8l1-1"/>',
    coin: '<circle cx="12" cy="12" r="9"/><path d="m7 9 2.5 7 2.5-7 2.5 7L17 9M6.5 12h11"/>',
    heart: '<path d="M12 21C2 14 1 10 3 6a5.4 5.4 0 0 1 9 0 5.4 5.4 0 0 1 9 0c2 4 1 8-9 15Z"/>',
    chat: '<path d="M21 11.7a8.9 8.9 0 1 0-16.7 4.4L3 21l5-1.3A9 9 0 0 0 21 11.7Z"/><path d="M8 10h8m-8 4h5"/>',
    time: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
    vote: '<rect x="5" y="4" rx="3" width="14" height="17"/><path d="m8 13 2.5 2.5L16 10M10 3h4"/>',
    listen:
      '<path d="M3 15v-3a9 9 0 0 1 18 0v3"/><rect x="3" y="12" width="5" height="8" rx="2"/><rect x="16" y="12" width="5" height="8" rx="2"/>',
    survey: '<path d="M14 4H5v17h14v-9M8 9h3M8 13h2M8 17h6M13 10l6-6 2 2-6 6-3 1Z"/>',
  };
  return (
    '<svg aria-hidden="true" width="' +
    size +
    '" height="' +
    size +
    '" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" stroke-width="1.9">' +
    paths[name] +
    '</svg>'
  );
};
export const art =
  '<svg class="halo" aria-hidden="true" width="156" height="144" viewBox="0 0 156 144"><defs><linearGradient id="a1" x1="0" x2="0.6" y1="0" y2="1"><stop stop-color="#fff2ac"/><stop offset=".44" stop-color="#ffd260"/><stop offset="1" stop-color="#ffb229"/></linearGradient><linearGradient id="a2" x1="0" x2="0.8" y1="0" y2="1"><stop stop-color="#f9aa24"/><stop offset="1" stop-color="#ffd772"/></linearGradient></defs><g fill="none" stroke="white" opacity=".24"><circle cx="85" cy="73" r="64"/><circle cx="85" cy="73" r="48"/><circle cx="85" cy="73" r="33"/></g><path d="M85 73 61 17a61 61 0 0 1 72 19Z" fill="#fff" opacity=".12"/><circle r="4" cx="40" cy="54" fill="#ffe7a5"/><circle r="3" cx="140" cy="102" fill="#ffd371"/><g transform="rotate(16 86 72)"><ellipse cx="87" cy="78" rx="33" ry="30" fill="#ae3e07"/><circle cx="86" cy="73" r="32" fill="#e07a08"/><circle cx="85" cy="69" r="32" fill="url(#a1)"/><circle cx="85" cy="69" r="26" fill="url(#a2)" stroke="#ffedac" stroke-width="1.8"/><path fill="none" stroke-linecap="round" stroke-linejoin="round" stroke="#934010" stroke-width="4.3" d="M71 60l7 20 7-20 7 20 7-20M69 69h32"/></g><path d="m115 23 3 8 8 3-8 3-3 8-3-8-8-3 8-3zM46 78l2 6 6 2-6 2-2 6-2-6-6-2 6-2z" fill="#fff8d9"/></svg>';
