import packed from "./blockLibrary.packed.json";
import { expandRows, type PackedRows } from "./packedJson";

import { unpackReviewedKits } from "./packedReviewedKits";

const data = unpackReviewedKits<PackedRows<Record<string, unknown>> & { pools: Record<string, unknown> }>(packed);
export default { pools: data.pools, blocks: expandRows(data) };
