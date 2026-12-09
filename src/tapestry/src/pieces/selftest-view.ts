// caps: notes-write
// Kit: the two things selftest.ts shows or draws, kept out of that bolt so the bolt stays plain logic.
// A plugin gives selfTestMethods its notify, and uses sprite() as one of its checks:
//   selfTestMethods({ name: 'Tucker', meantFor: '...', notify: selfTestView.notify, checks: [stCheck.panel(...),
//   selfTestView.sprite('koala')] })
//   notify(text)  a Notice with the result
//   sprite(who) a check: the character on the panel's canvas (ctx.view.canvas, found by an earlier stCheck.panel) has
//   drawn something
'use strict';

const selfTestView = {
  notify(text) {
    const { Notice } = require('obsidian');
    new Notice(text);
  },

  sprite(who) {
    return {
      name: who + ' draws',
      run: async (plugin, ctx) => {
        await new Promise((resolve) => window.setTimeout(resolve, 500));
        const canvas = ctx.view.canvas;
        const pixels = canvas.getContext('2d').getImageData(0, 0, canvas.width, canvas.height).data;
        let litPixels = 0;
        for (let i = 3; i < pixels.length; i += 4) if (pixels[i]) litPixels++;
        return [litPixels > 500, litPixels + ' pixels'];
      }
    };
  }
};

if (typeof module !== 'undefined') module.exports = { selfTestView };
