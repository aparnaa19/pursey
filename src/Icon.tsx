import {
  mdiAirplane, mdiBabyCarriage, mdiBasket, mdiBookOpenVariant, mdiBullseye, mdiCar, mdiCart, mdiCellphone, mdiCoffee,
  mdiDumbbell, mdiFlower, mdiHeart, mdiPalette, mdiPaw, mdiShape, mdiShopping, mdiStar, mdiBus, mdiDotsHorizontal, mdiGift, mdiHelp, mdiHome, mdiLightningBolt,
  mdiLipstick, mdiMedicalBag, mdiMovieOpen, mdiSilverwareForkKnife, mdiTshirtCrew,
} from '@mdi/js';
import { createContext, useContext, type CSSProperties } from 'react';
import type { Category } from './db';

export function Icon({ path, size = 22 }: { path: string; size?: number }) {
  return (
    <svg className="icon" viewBox="0 0 24 24" width={size} height={size} aria-hidden="true">
      <path d={path} />
    </svg>
  );
}

const GREY = '#9a8a92';

const LOOKS: Record<string, [icon: string, colour: string]> = {
  food: [mdiSilverwareForkKnife, '#ee8450'],
  groceries: [mdiBasket, '#62b05c'],
  beauty: [mdiLipstick, '#e5659b'],
  clothes: [mdiTshirtCrew, '#9d7ad9'],
  shopping: [mdiShopping, '#c98a4b'],
  travel: [mdiBus, '#4f9fdb'],
  bills: [mdiLightningBolt, '#dda11f'],
  health: [mdiMedicalBag, '#e46b6b'],
  home: [mdiHome, '#b98a66'],
  entertainment: [mdiMovieOpen, '#7686dd'],
  gifts: [mdiGift, '#cb69bb'],
  misc: [mdiShape, '#3fae9f'],
};

/** What she can pick from for her own categories. */
export const ICONS: Record<string, string> = {
  star: mdiStar, heart: mdiHeart, bullseye: mdiBullseye, bag: mdiShopping, cart: mdiCart, coffee: mdiCoffee, flower: mdiFlower,
  paw: mdiPaw, book: mdiBookOpenVariant, baby: mdiBabyCarriage, gym: mdiDumbbell, plane: mdiAirplane, car: mdiCar,
  phone: mdiCellphone, palette: mdiPalette, food: mdiSilverwareForkKnife, home: mdiHome, gift: mdiGift,
};
export const COLOURS = ['#e5659b', '#e46b6b', '#ee8450', '#dda11f', '#62b05c', '#3fae9f', '#4f9fdb', '#9d7ad9'];

/** null = no category chosen yet */
function look(id: string | null, saved?: Category): [icon: string, colour: string] {
  if (id === null) return [mdiHelp, GREY];
  const [icon, colour] = LOOKS[id] ?? [mdiDotsHorizontal, GREY];
  return [ICONS[saved?.icon ?? ''] ?? icon, saved?.colour ?? colour];
}

/** The saved categories by id, so icons and colours she picked show everywhere. */
export const SavedCategories = createContext<Map<string, Category>>(new Map());

export function useCategoryLook() {
  const saved = useContext(SavedCategories);
  return (id: string | null) => {
    const [icon, colour] = look(id, id === null ? undefined : saved.get(id));
    return { icon, colour };
  };
}

export function CategoryIcon({ id }: { id: string | null }) {
  const { icon, colour } = useCategoryLook()(id);
  return <Badge path={icon} colour={colour} />;
}

/** An icon on a soft tint of its own colour. */
export function Badge({ path, colour = GREY }: { path: string; colour?: string }) {
  return (
    <span className="badge" style={{ '--c': colour } as CSSProperties}>
      <Icon path={path} size={20} />
    </span>
  );
}
