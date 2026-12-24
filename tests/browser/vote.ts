import { MAP_LABELS, type MapId } from "../../src/shared/constants.js";

interface VotePage {
  locator(selector: string): { waitFor(): Promise<void>; count(): Promise<number>; click(): Promise<void> };
}

/** Votes for the wanted arena. If it is not offered, the lab or the desert always is. */
export async function voteForMap(page: VotePage, wanted: MapId): Promise<MapId> {
  await page.locator(".map-vote-grid").waitFor();
  for (const id of [wanted, "super_meth_lab", "desert_rv"] as const) {
    const card = page.locator(`.map-vote-card:has(.map-vote-name:text-is("${MAP_LABELS[id]}"))`);
    if (await card.count() === 0) continue;
    await card.click();
    await page.locator(".map-vote-card.is-picked").waitFor();
    return id;
  }
  throw new Error("No arena to vote for");
}
