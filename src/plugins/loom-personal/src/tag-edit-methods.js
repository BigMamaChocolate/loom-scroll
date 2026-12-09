// caps: notes-read, notes-write
// The Off Home's card buttons It's done, Later and Never: tag and front matter edits on the card's notes. Front matter
// goes through app.fileManager.processFrontMatter, the inline #tag through app.vault.process (never vault.modify).
// Loom's decisions store is not used. getTagEditMethods() returns methods that the plugin class takes on
// (Object.assign onto its prototype), so `this` is the plugin.
'use strict';
const { getEditPlan, getTagsEdited, getInlineTagRemoved } = require('../../../bolts/src/tag-edit/tag-edit.ts');
const { getTomorrow } = require('../../../bolts/src/tag-skip/tag-skip.ts');

/** @returns {object} the tagEdit method, for Object.assign onto the plugin class */
function getTagEditMethods() {
  return {
    /**
     * @this {any} the plugin
     * @param {{ tag: string, path: string, paths?: string[] }} tagged the card's tag and note(s)
     * @param {'done' | 'later' | 'never'} how
     * @returns {Promise<boolean>} true when every note was edited
     */
    tagEdit: async function (tagged, how) {
      const { vault, fileManager } = this.app;
      const plan = getEditPlan(how, tagged.tag, getTomorrow(Date.now()));
      let isEdited = true;
      for (const path of tagged.paths || [tagged.path]) {
        const file = vault.getAbstractFileByPath(path);
        if (!file) {
          isEdited = false;
          continue;
        }
        await fileManager.processFrontMatter(file, (front) => {
          /* eslint-disable no-param-reassign -- processFrontMatter hands in the front matter object to edit */
          if (plan.later) front['loom-later'] = plan.later;
          else front.tags = getTagsEdited(front.tags, plan);
          /* eslint-enable no-param-reassign */
        });
        if (plan.remove) await vault.process(file, (text) => getInlineTagRemoved(text, plan.remove));
      }
      return isEdited;
    }
  };
}

module.exports = { getTagEditMethods };
