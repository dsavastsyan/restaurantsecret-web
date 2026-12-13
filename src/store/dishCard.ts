import { useSyncExternalStore } from "react";

import { apiGet } from "@/lib/requests";
import { flattenMenuDishes } from "@/lib/nutrition";
import { formatDescription } from "@/lib/text";
import { formatMenuCapturedAt } from "@/lib/dates";
import { getAuthState } from "@/store/auth";

type DishCardDraft = {
  id?: number | string;
  dishName: string;
  restaurantSlug: string;
  restaurantName?: string;
  isFreeAccess?: boolean;
  // Что страница меню уже знает о блюде. Карточка перечитывает меню без `plain=1`,
  // поэтому цена и состав из обычного меню ресторана приходят отсюда.
  plainOffer?: { price_rub?: number | string | null; price_from?: boolean } | null;
  composition?: string | null;
  compositionSource?: string | null;
};

type DishCardData = {
  id?: number | string;
  name: string;
  restaurantSlug: string;
  restaurantName?: string;
  isFreeAccess?: boolean;
  portionLabel: string;
  kcal?: number | null;
  proteins_g?: number | null;
  fats_g?: number | null;
  carbs_g?: number | null;
  price?: number | null;
  priceFrom?: boolean;
  composition_text?: string | null;
  compositionSource?: string | null;
  allergensList: string[];
  weight?: number | null;
  menuCapturedAtLabel?: string;
};

type DishCardState = {
  isOpen: boolean;
  isLoading: boolean;
  isReadOnly: boolean;
  error: string;
  data: DishCardData | null;
  open: (draft: DishCardDraft) => Promise<void>;
  openPreview: (
    dish: Record<string, unknown>,
    draft: DishCardDraft,
    capturedAt?: string | null,
  ) => void;
  close: () => void;
};

const listeners = new Set<() => void>();

const notify = () => {
  listeners.forEach((listener) => listener());
};

const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => listeners.delete(listener);
};

const initialSlice = {
  isOpen: false,
  isLoading: false,
  isReadOnly: false,
  error: "",
  data: null,
};

let state: DishCardState = {
  ...initialSlice,
  open: async () => undefined,
  openPreview: () => undefined,
  close: () => undefined,
};

const updateState = (partial: Partial<DishCardState>) => {
  state = { ...state, ...partial };
  notify();
};

const parseNumeric = (value: unknown): number | null => {
  if (value == null) return null;
  if (typeof value === "number" && Number.isFinite(value)) return value;
  const normalized = String(value)
    .replace(/,/g, ".")
    .replace(/[^0-9.\-]/g, "")
    .trim();
  const num = Number(normalized);
  return Number.isFinite(num) ? num : null;
};

const pickNumber = (dish: Record<string, unknown>, keys: string[]) => {
  for (const key of keys) {
    const value = dish?.[key];
    const parsed = parseNumeric(value);
    if (parsed !== null) return parsed;
  }
  return null;
};

const normalizeAllergens = (dish: Record<string, unknown> | null) => {
  const candidates = [
    dish?.allergens,
    dish?.allergens_list,
    dish?.allergensList,
    dish?.allergy,
    dish?.allergies,
    dish?.allergy_list,
    dish?.undesired,
    dish?.undesirable,
    dish?.bad_products,
    (dish as any)?.warnings?.allergens,
  ];

  const result = new Set<string>();

  for (const candidate of candidates) {
    if (!candidate) continue;
    if (Array.isArray(candidate)) {
      candidate.forEach((item) => {
        if (item == null) return;
        const value = String(item).trim();
        if (value) result.add(value);
      });
      continue;
    }

    if (typeof candidate === "string") {
      candidate
        .split(/[;,\n]/)
        .map((item) => item.trim())
        .filter(Boolean)
        .forEach((item) => result.add(item));
      continue;
    }

    if (typeof candidate === "object") {
      Object.values(candidate)
        .map((item) => String(item).trim())
        .filter(Boolean)
        .forEach((item) => result.add(item));
    }
  }

  return Array.from(result);
};

const sanitizePortionLabel = (label: string) => {
  const withoutPerPrefix = label
    .trim()
    .replace(/^per\s+/i, "")
    .replace(/\b1\s*порц(?:ия|ии|ий)?\.?\b/gi, "1 порция")
    .replace(/\bпорц(?:ия|ии|ий)?\.?\b/gi, "порция")
    .replace(/^1\s*(portion|serving)\s*/i, "1 порция ")
    .replace(/^(portion|serving)\s*/i, "1 порция ");

  const cleaned = withoutPerPrefix.replace(/\s+/g, " ").trim();
  if (/^порция\b/i.test(cleaned)) return cleaned.replace(/^порция\b/i, "1 порция");
  return cleaned;
};

const buildPortionLabel = (dish: Record<string, unknown>) => {
  const explicitLabel =
    (dish?.portionLabel as string) ||
    (dish?.portion_label as string) ||
    (dish?.portion as string) ||
    (dish?.per as string);

  if (explicitLabel && explicitLabel.trim().length > 0) {
    const cleaned = sanitizePortionLabel(explicitLabel);
    if (cleaned) return cleaned;
  }

  const weight = pickNumber(dish, [
    "weight",
    "weight_g",
    "weightGrams",
    "portion_weight",
    "serving_weight",
    "grammage",
    "portion_size",
    "portionSize",
  ]);

  if (weight !== null) {
    return `${Math.round(weight)} г`;
  }

  return "1 порция";
};

const findDishInMenu = (
  menuDishes: Record<string, unknown>[],
  draft: DishCardDraft,
) => {
  const targetName = draft.dishName.trim().toLowerCase();

  return menuDishes.find((item) => {
    const idsToCompare = [item.id, (item as any).dish_id, (item as any).dishId];
    if (
      draft.id != null &&
      idsToCompare.some((id) => id != null && String(id) === String(draft.id))
    ) {
      return true;
    }

    const namesToCompare = [
      item.name,
      (item as any).dishName,
      (item as any).canonical_name,
      (item as any).slug,
    ]
      .map((value) => (typeof value === "string" ? value.trim().toLowerCase() : null))
      .filter(Boolean);

    return namesToCompare.some((name) => name === targetName);
  });
};

const buildDishAccessKey = (dish: Record<string, unknown>) => {
  const id = dish?.id ?? (dish as any)?.dish_id ?? (dish as any)?.dishId;
  if (id != null && id !== "") return `id:${id}`;

  return `name:${String(dish?.name || "").trim().toLowerCase()}`;
};

// Цена и состав из обычного меню ресторана добавляются к блюду, только если в ответе
// сервера их нет: собственные данные блюда главнее.
const withPlainOffer = (dish: Record<string, unknown>, draft: DishCardDraft) => {
  const merged: Record<string, unknown> = { ...dish };
  const offerPrice = parseNumeric(draft.plainOffer?.price_rub);
  if (merged.price == null || !Number.isFinite(Number(merged.price))) {
    if (offerPrice !== null && offerPrice > 0) {
      merged.price = offerPrice;
      merged.priceFrom = Boolean(draft.plainOffer?.price_from);
    }
  }
  const hasComposition = [merged.composition_text, merged.composition, merged.ingredients, merged.description]
    .some((value) => typeof value === "string" && value.trim().length > 0);
  if (!hasComposition && draft.composition && draft.compositionSource === "plain_menu") {
    merged.composition = draft.composition;
    merged.compositionSource = "plain_menu";
  }
  return merged;
};

const resolveRestaurantName = (menu: Record<string, unknown>, draft: DishCardDraft) => {
  const restaurantFromMenu =
    (menu?.name as string) ||
    (menu as any)?.restaurant?.name ||
    (menu as any)?.info?.name;
  return draft.restaurantName || restaurantFromMenu || undefined;
};

const deriveCardData = (
  dish: Record<string, unknown>,
  draft: DishCardDraft,
  restaurantName?: string,
  capturedAt?: string | null,
  isFreeAccess?: boolean,
): DishCardData => {
  const name =
    (dish?.name as string) ||
    (dish as any)?.dishName ||
    draft.dishName;

  const kcal = pickNumber(dish, ["kcal", "calories", "energy", "energy_kcal"]);
  const proteins = pickNumber(dish, ["protein", "proteins", "proteins_g", "protein_g"]);
  const fats = pickNumber(dish, ["fat", "fats", "fat_g", "fats_g"]);
  const carbs = pickNumber(dish, ["carb", "carbs", "carbohydrates", "carbs_g"]);

  const composition = formatDescription(
    (dish?.composition_text as string) ||
    (dish?.composition as string) ||
    (dish?.ingredients as string) ||
    (dish?.description as string),
    "",
  );

  return {
    id: (dish?.id as number | string) ?? draft.id,
    name,
    restaurantSlug: draft.restaurantSlug,
    restaurantName: restaurantName || draft.restaurantName,
    isFreeAccess: Boolean(isFreeAccess ?? draft.isFreeAccess),
    portionLabel: buildPortionLabel(dish),
    kcal,
    proteins_g: proteins,
    fats_g: fats,
    carbs_g: carbs,
    price: pickNumber(dish, ["price", "price_rub", "priceRub", "cost"]),
    priceFrom: Boolean(dish?.priceFrom),
    composition_text: composition,
    compositionSource: composition && dish?.compositionSource === "plain_menu" ? "plain_menu" : null,
    allergensList: normalizeAllergens(dish),
    weight: pickNumber(dish, ["weight", "weight_g", "weightGrams", "portion_weight", "serving_weight", "grammage", "portion_size", "portionSize"]),
    menuCapturedAtLabel: formatMenuCapturedAt(capturedAt),
  };
};

async function openDishCard(draft: DishCardDraft) {
  updateState({ ...initialSlice, isOpen: true, isLoading: true });
  try {
    const accessToken = getAuthState().accessToken;
    const menu = await apiGet(
      `/restaurants/${draft.restaurantSlug}/menu`,
      accessToken ? { headers: { Authorization: `Bearer ${accessToken}` } } : {},
    );
    const dishes = flattenMenuDishes(menu);
    const found = findDishInMenu(dishes, draft);

    if (!found) {
      throw new Error("Блюдо не найдено в меню ресторана");
    }
    const match = withPlainOffer(found as Record<string, unknown>, draft);

    const freeDishKeys = new Set(dishes.slice(0, 3).map((dish) => buildDishAccessKey(dish)));
    const isFreeAccess = Boolean(draft.isFreeAccess) || freeDishKeys.has(buildDishAccessKey(match));

    const data = deriveCardData(
      match,
      draft,
      resolveRestaurantName(menu, draft),
      (menu as any)?.menuCapturedAt as string | null,
      isFreeAccess,
    );
    updateState({
      ...state,
      ...initialSlice,
      isOpen: true,
      data,
    });
  } catch (error) {
    const message =
      error instanceof Error && error.message
        ? error.message
        : "Не удалось открыть карточку блюда";
    updateState({ ...initialSlice, isOpen: true, isLoading: false, error: message });
  }
}

function openPreviewDishCard(
  dish: Record<string, unknown>,
  draft: DishCardDraft,
  capturedAt?: string | null,
) {
  const data = deriveCardData(
    dish,
    draft,
    draft.restaurantName,
    capturedAt,
    true,
  );
  updateState({
    ...initialSlice,
    isOpen: true,
    isReadOnly: true,
    data,
  });
}

function closeDishCard() {
  updateState({ ...initialSlice });
}

state = {
  ...state,
  open: openDishCard,
  openPreview: openPreviewDishCard,
  close: closeDishCard,
} as DishCardState;

export const useDishCardStore = <T,>(selector: (state: DishCardState) => T): T => {
  const snapshot = useSyncExternalStore(subscribe, () => state, () => state);
  return selector(snapshot);
};

export type { DishCardData, DishCardDraft };
