// caps: none
// Tapestry (view logic): the page stack of a list-and-pages settings screen. Pages are data (an id, a title and
// children); the stack is the ids walked down from the first page. Pure: no Obsidian, no drawing.

type Page = {
  id: string;
  title: string;
  children?: Page[];
  [member: string]: unknown;
};

/** @returns the page the ids lead to (no ids = the first page), or null when an id is not there */
function getPageAt(root: Page, ids: string[]): Page | null {
  let page: Page | null = root;
  for (const pageId of ids) {
    page = (page.children || []).find((child) => child.id === pageId) || null;
    if (!page) return null;
  }
  return page;
}

/** @returns the ids up to the first one that leads nowhere */
function getValidStack(root: Page, ids: string[]): string[] {
  const valid: string[] = [];
  for (const pageId of ids) {
    if (!getPageAt(root, [...valid, pageId])) break;
    valid.push(pageId);
  }
  return valid;
}

/** @returns a new stack with the page opened on top */
function getOpened(stack: string[], pageId: string): string[] {
  return [...stack, pageId];
}

/** @returns a new stack one page back (the first page stays the first page) */
function getBack(stack: string[]): string[] {
  return stack.slice(0, -1);
}

/** @returns the pages from the first page down to the open one */
function getTrail(root: Page, stack: string[]): Page[] {
  const trail = [root];
  stack.forEach((_pageId, index) => {
    const page = getPageAt(root, stack.slice(0, index + 1));
    if (page) trail.push(page);
  });
  return trail;
}

if (typeof module !== 'undefined') module.exports = { getPageAt, getValidStack, getOpened, getBack, getTrail };
