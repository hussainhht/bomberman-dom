export const localPlay = import.meta.env?.MODE === "pages";
export const assetRoot = localPlay ? "./assets/" : "/assets/";
