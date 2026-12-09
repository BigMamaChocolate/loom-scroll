// caps: none
// Tapestry (view): Home: the one list of the view's parts. home-view.ts mixes them onto WorkHomeView in this order
// (mixInMethods refuses two parts with the same method name).
const { WorkHomeCards } = require('./home-cards.ts');
const { WorkHomeCardNote } = require('./home-card-note.ts');
const { WorkHomeDesktopRow } = require('./home-desktop-row.ts');
const { WorkHomeMediaCard } = require('./home-media-card.ts');
const { WorkHomeShotCard } = require('./home-shot-card.ts');
const { WorkHomeReviewCard } = require('./home-review-card.ts');
const { WorkHomeNextCard } = require('./home-next-card.ts');
const { WorkHomeDraw } = require('./home-draw.ts');
const { WorkHomeDrop } = require('./home-drop.ts');
const { WorkHomeFeed } = require('./home-feed.ts');
const { WorkHomeHero } = require('./home-hero.ts');
const { WorkHomeHeroPhone } = require('./home-hero-phone.ts');
const { WorkHomePinnedBar } = require('./home-pinned-bar.ts');
const { HomePinnedFlight } = require('./home-pinned-flight.ts');
const { HomeDesktopTopButton } = require('./home-desktop-top-button.ts');
const { WorkHomeInput } = require('./home-input.ts');
const { HomeOpening } = require('./home-opening-view.ts');
const { WorkHomeLayout } = require('./home-layout.ts');
const { HomePhoneLayout } = require('./home-phone-layout-view.ts');
const { WorkHomeLook } = require('./home-look-rows.ts');
const { WorkHomeStampTitle } = require('./home-stamp-title.ts');
const { WorkHomeCardArt } = require('./home-card-art.ts');
const { WorkHomeLookClear } = require('./home-look-clear.ts');
const { WorkHomeLookHold } = require('./home-look-hold.ts');
const { HomeLookWordLines } = require('./home-look-word-lines.ts');
const { HomeLookFootWords } = require('./home-look-foot-words-view.ts');
const { HomeLookHeadlineFoot } = require('./home-look-headline-foot.ts');
const { HomeLookHeadlineTop } = require('./home-look-headline-top.ts');
const { HomeLookPill } = require('./home-look-pill.ts');
const { HomeLookWordEdges } = require('./home-look-word-edges.ts');
const { HomeLookDrop } = require('./home-look-drop.ts');
const { WorkHomeLookPhone } = require('./home-look-phone-draw.ts');
const { HomePhoneCard } = require('./home-phone-card.ts');
const { HomePhoneMenu } = require('./home-phone-menu.ts');
const { HomePhoneRows } = require('./home-phone-rows.ts');
const { HomePhoneRowLabel } = require('./home-phone-row-label.ts');
const { HomePhoneTile } = require('./home-phone-tile.ts');
const { WorkHomeLookEmpty } = require('./home-look-empty.ts');
const { WorkHomePoints } = require('./home-points.ts');
const { WorkHomeReveal } = require('./home-reveal.ts');
const { WorkHomeSnapshot } = require('./home-snapshot.ts');
const { HomeLateHold } = require('./home-late-hold.ts');
const { HomeTides } = require('./home-tides.ts');
const { HomePictureSource } = require('./home-picture-source.ts');
const { HomeTidesRedo } = require('./home-tides-redo.ts');
const { HomeCardRedraw } = require('./home-card-redraw.ts');
const { HomeTidesPage } = require('./home-tides-page.ts');
const { HomeTidesAppend } = require('./home-tides-append.ts');
const { HomeTidesWarm } = require('./home-tides-warm.ts');
const { HomeArtRetry } = require('./home-art-retry.ts');
const { WorkHomeThread } = require('./home-thread-loader.ts');
const { HomeTidesWindow } = require('./home-tides-window.ts');
const { HomeKeepScroll } = require('./home-keep-scroll.ts');
const { HomeActs } = require('./home-acts.ts');
const { HomeKeepFeed } = require('./home-keep-feed.ts');
const { HomeCardClose } = require('./home-card-close.ts');
const { HomeCardFlip } = require('./home-card-flip.ts');
const { HomeCardsFold } = require('./home-cards-fold.ts');
const { HomeGlyphMotion } = require('./home-glyph-motion.ts');
const { HomePhonePost } = require('./home-phone-post.ts');
const { HomeLookActs } = require('./home-look-acts.ts');
const { HomeTagFilter } = require('./home-tag-filter-view.ts');
const { HomePhoneTopButton } = require('./home-phone-top-button.ts');
const { HomeDailyNote } = require('./home-daily-note.ts');
const { HomeLookRecent } = require('./home-look-recent.ts');
const { HomeMeetingThoughts } = require('./home-meeting-thoughts.ts');
const { HomeNextEventRows } = require('./home-next-event-rows.ts');
const { HomeTodosCard } = require('./home-todos-card.ts');
const { HomeStartCard } = require('./home-start-card.ts');

/** Every class whose methods are mixed onto WorkHomeView, in order. */
const HOME_PARTS = [
  WorkHomeLayout,
  HomePhoneLayout,
  WorkHomeReveal,
  WorkHomeHero,
  WorkHomeHeroPhone,
  WorkHomePinnedBar,
  HomePinnedFlight,
  HomeDesktopTopButton,
  HomeTagFilter,
  HomePhoneTopButton,
  HomeOpening,
  WorkHomeDraw,
  WorkHomeInput,
  WorkHomeDrop,
  WorkHomePoints,
  WorkHomeFeed,
  WorkHomeCardNote,
  WorkHomeMediaCard,
  WorkHomeLook,
  WorkHomeStampTitle,
  WorkHomeCardArt,
  WorkHomeLookClear,
  WorkHomeLookHold,
  HomeLookWordLines,
  HomeLookFootWords,
  HomeLookHeadlineFoot,
  HomeLookHeadlineTop,
  HomeLookPill,
  HomeLookWordEdges,
  HomeLookDrop,
  WorkHomeLookPhone,
  HomePhoneCard,
  HomePhoneMenu,
  HomePhoneRows,
  HomePhoneRowLabel,
  HomePhoneTile,
  WorkHomeLookEmpty,
  WorkHomeSnapshot,
  WorkHomeCards,
  WorkHomeDesktopRow,
  WorkHomeShotCard,
  WorkHomeReviewCard,
  WorkHomeNextCard,
  HomeLateHold,
  HomeTides,
  HomeTidesPage,
  HomeTidesAppend,
  HomeTidesWarm,
  HomeArtRetry,
  WorkHomeThread,
  HomeTidesWindow,
  HomeTidesRedo,
  HomePictureSource,
  HomeCardRedraw,
  HomeKeepScroll,
  HomeActs,
  HomeLookActs,
  HomeKeepFeed,
  HomeCardClose,
  HomeCardFlip,
  HomeCardsFold,
  HomeGlyphMotion,
  HomePhonePost,
  HomeDailyNote,
  HomeLookRecent,
  HomeMeetingThoughts,
  HomeNextEventRows,
  HomeTodosCard,
  HomeStartCard
];

if (typeof module !== 'undefined') module.exports = { HOME_PARTS };
