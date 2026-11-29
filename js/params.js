// params.js — параметры адреса (?dev=1, ?level=, ?lang= и т.д.) работают только при локальном запуске;
// localtest.me — имя, которое ведёт на 127.0.0.1: телефон по кабелю (adb reverse), ссылка кликается в мессенджерах.
// на платформах (Яндекс, CrazyGames, Playgama) режим разработчика и тестовые параметры отключены.
export const isLocalHost = (h = location.hostname, proto = location.protocol) => proto === 'file:' || /^(localhost|127\.|192\.168\.|10\.|\[::1\])/.test(h) || h === 'localtest.me';
export const params = new URLSearchParams(isLocalHost() ? location.search : '');
