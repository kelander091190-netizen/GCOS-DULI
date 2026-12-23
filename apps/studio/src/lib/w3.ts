// Keep the editor's tree operations and schema in sync with the existing W3 implementation.
export { buildBlock } from '../../../web/src/lib/w3/build';
export { removeNode, updateProps, reid } from '../../../web/src/lib/w3/tree';
export { errorsOnly, validateBlocks } from '../../../web/src/lib/w3/validate';
export type { BlockNode } from '../../../web/src/lib/w3/types';
