const starPoints = Array.from({ length: 10 }, (unused, place) => {
  const angle = ((place * 36 - 90) * Math.PI) / 180;
  const reach = place % 2 === 0 ? 13.5 : 5.6;
  return `${(16 + reach * Math.cos(angle)).toFixed(1)} ${(17 + reach * Math.sin(angle)).toFixed(1)}`;
});

export const logoParts = {
  check: { paint: "line", d: "M6 17 L13 24 L26 9" },
  arrow: { paint: "line", d: "M5 16 L27 16 M18 7 L27 16 L18 25" },
  rise: { paint: "line", d: "M4 24 L12 15 L18 20 L28 8" },
  wave: { paint: "line", d: "M4 12 C8 7 12 7 16 12 C20 17 24 17 28 12 M4 21 C8 16 12 16 16 21 C20 26 24 26 28 21" },
  wheel: { paint: "line", d: "M5 16 A11 11 0 1 0 27 16 A11 11 0 1 0 5 16 Z M16 5 L16 27 M6.5 10.5 L25.5 21.5 M6.5 21.5 L25.5 10.5" },
  spanner: { paint: "line", d: "M7 25 L17.6 14.4 M21.5 5 A5.5 5.5 0 1 0 27 10.5" },
  cup: { paint: "line", d: "M5.5 8 L21.5 8 L21.5 18 A7 7 0 0 1 14.5 25 L12.5 25 A7 7 0 0 1 5.5 18 Z M21.5 11 L23.5 11 A3.5 3.5 0 0 1 23.5 18 L21.5 18" },
  book: { paint: "line", d: "M16 9 L16 26 M16 9 C13 6.5 8 6 4 7 L4 24 C8 23 13 23.5 16 26 C19 23.5 24 23 28 24 L28 7 C24 6 19 6.5 16 9" },
  clock: { paint: "line", d: "M16 4 A12 12 0 1 0 16 28 A12 12 0 1 0 16 4 Z M16 9.5 L16 16 L20.5 19" },
  sun: { paint: "line", d: "M11 16 A5 5 0 1 0 21 16 A5 5 0 1 0 11 16 Z M16 3.5 L16 6.5 M16 25.5 L16 28.5 M3.5 16 L6.5 16 M25.5 16 L28.5 16 M7.2 7.2 L9.3 9.3 M22.7 22.7 L24.8 24.8 M7.2 24.8 L9.3 22.7 M22.7 9.3 L24.8 7.2" },
  bag: { paint: "line", d: "M6 11 L26 11 L24.5 28 L7.5 28 Z M11.5 14.5 L11.5 9 A4.5 4.5 0 0 1 20.5 9 L20.5 14.5" },
  pin: { paint: "line", d: "M16 28.5 C10.5 21.5 7 17 7 12.5 A9 9 0 0 1 25 12.5 C25 17 21.5 21.5 16 28.5 Z M13 12.5 A3 3 0 1 0 19 12.5 A3 3 0 1 0 13 12.5 Z" },
  box: { paint: "line", d: "M16 4 L27 9.5 L27 22.5 L16 28 L5 22.5 L5 9.5 Z M5 9.5 L16 15 L27 9.5 M16 15 L16 28" },
  tag: { paint: "line", d: "M4.5 5 L15 5 L28 18 L17.5 28.5 L4.5 15.5 Z M10 10.4 L10 10.6" },
  receipt: { paint: "line", d: "M7 3.5 L25 3.5 L25 28.5 L22 26 L19 28.5 L16 26 L13 28.5 L10 26 L7 28.5 Z M11.5 10 L20.5 10 M11.5 15 L20.5 15 M11.5 20 L17 20" },
  note: { paint: "line", d: "M12 23 A3 3 0 1 1 6 23 A3 3 0 1 1 12 23 Z M25 20.5 A3 3 0 1 1 19 20.5 A3 3 0 1 1 25 20.5 Z M12 23 L12 8 L25 5 L25 20.5" },
  arch: { paint: "fill", d: "M5 29 L5 15 A11 11 0 0 1 27 15 L27 29 Z" },
  sunrise: { paint: "fill", d: "M5 21 A11 11 0 0 1 27 21 Z" },
  peak: { paint: "fill", d: "M4 27 L16 6 L28 27 Z" },
  leaf: { paint: "fill", d: "M5 27 Q5 5 27 5 Q27 27 5 27 Z" },
  drop: { paint: "fill", d: "M16 3 L24 17 A8.5 8.5 0 1 1 8 17 Z" },
  house: { paint: "fill", d: "M16 4 L28.5 15 L24.5 15 L24.5 27.5 L7.5 27.5 L7.5 15 L3.5 15 Z" },
  heart: { paint: "fill", d: "M16 27.5 C5 19 3.5 12 7 8 C10 4.8 14.5 6 16 10 C17.5 6 22 4.8 25 8 C28.5 12 27 19 16 27.5 Z" },
  star: { paint: "fill", d: `M${starPoints.join(" L")} Z` },
  bolt: { paint: "fill", d: "M18.5 3 L7 18 L15 18 L13 29 L25 13.5 L17 13.5 Z" },
  flame: { paint: "fill", d: "M16 3 C16.5 9 24 12 24 20 A8 8 0 0 1 8 20 C8 16.5 9.5 14 12 12 C12.5 15 13.5 16.5 15 17 C14 12 14 7.5 16 3 Z" },
  bell: { paint: "fill", d: "M16 3.5 A2.2 2.2 0 0 1 18.2 5.9 C22 7.3 24 10.8 24 15 L24 20 L27 24 L5 24 L8 20 L8 15 C8 10.8 10 7.3 13.8 5.9 A2.2 2.2 0 0 1 16 3.5 Z M12.8 25.8 L19.2 25.8 A3.2 3.2 0 0 1 12.8 25.8 Z" },
  moon: { paint: "fill", d: "M20 3.5 A13 13 0 1 0 28.5 19 A10.5 10.5 0 0 1 20 3.5 Z" },
  chat: { paint: "fill", d: "M6 5 L26 5 A3 3 0 0 1 29 8 L29 19 A3 3 0 0 1 26 22 L15 22 L9 28 L9 22 L6 22 A3 3 0 0 1 3 19 L3 8 A3 3 0 0 1 6 5 Z" },
};
