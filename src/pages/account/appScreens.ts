// Функции приложения: подписи под телефоном в кабинете и список на шаге отмены.
import { APP_STORE_URL, ANYEAT_SITE_URL, RUSTORE_URL as ANDROID_APK_URL } from "@/components/AnyEatLaunchModal.jsx";
import { visitorDevice } from "@/lib/appLinks.js";

export const APP_SCREENS = [
  "Подбор рациона на неделю под ваш вкус",
  "Еда одной фразой или по фото",
  "КБЖУ блюд в ресторанах",
  "Штрихкоды и этикетки",
  "Всё за день в дневнике",
  "Статистика за неделю и месяц",
];

export function appUrlForDevice() {
  const device = visitorDevice();
  if (device === "ios") return APP_STORE_URL;
  return device === "android" ? ANDROID_APK_URL : ANYEAT_SITE_URL;
}

export { APP_STORE_URL, ANDROID_APK_URL };
