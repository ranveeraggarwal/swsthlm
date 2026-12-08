// The site's public changelog: one entry per month, newest first.
//
// This is a *curated* list of major, user-visible feature work — the things a
// returning dancer would notice. It is deliberately not a commit log: data
// additions, scraper runs, dependency bumps, copy tweaks, and internal
// refactors don't belong here. A rough bar: if you couldn't explain the change
// to someone standing on the dance floor, leave it out.
//
// Maintaining it is a manual step, and it belongs to the feature PR itself —
// not a follow-up, and not a post-merge sweep. Add the line in the same PR that
// ships the feature:
//
//   1. If the current month isn't at the top of `CHANGELOG` yet, add it there
//      with a `summary` naming the month's theme in a few words.
//   2. Append a `{ title, description }` to that month's `items`.
//   3. Keep `CHANGELOG` sorted newest-month-first. `changelog.test.ts` checks
//      the ordering, the "YYYY-MM" shape, and that nothing is left blank.
//
// **Entries are written in English only.** The timeline's chrome around them —
// its heading, the collapse control, the month names — is translated like the
// rest of the site, and the Swedish view carries a line saying these entries
// aren't. That's deliberate (#264): a changelog is written per release and
// sits next to a git log, so making every future feature PR write two
// languages costs more than it returns. Don't add a `sv` field here without
// reversing that decision first.
//
// Write the description for a dancer, not a reviewer: what they can now do,
// in one sentence, no issue numbers or file names.
//
//   good: "Subscribe once and the whole schedule appears in your calendar app."
//   bad:  "Implemented the ICS feed route (#8) with per-event VEVENT output."
//
// There is deliberately no CI gate on this. Whether a change is "major" is a
// judgment call, and a check that fired on every code PR would just train
// everyone to ignore it. The reminder lives in `CLAUDE.md` instead, so it's
// already in context before the feature is written.

export interface ChangelogItem {
  /** Short, user-facing name for the change. Sentence case, no trailing period. */
  title: string;
  /** One sentence on what it means for someone using the site. */
  description: string;
}

export interface ChangelogEntry {
  /** "YYYY-MM" — the month the work reached the live site. */
  month: string;
  /** The month's theme in a few words, shown next to the date. */
  summary: string;
  /** Major changes that shipped that month, roughly most-significant first. */
  items: ChangelogItem[];
}

export const CHANGELOG: ChangelogEntry[] = [
  {
    month: '2026-12',
    summary: 'Snowfall and connected event pages',
    items: [
      {
        title: 'Clickable event pages with upcoming dates and venue links',
        description:
          'Every event title on the calendar now links straight to its dedicated page, where you can also jump to other upcoming dates in the series or more dances at the same venue.',
      },
      {
        title: 'Seasonal winter theme',
        description:
          'Through the end of February, the theme button cycles through light, dark, and a snowflake mode that pairs the dark ballroom palette with gentle snowfall settling on event cards.',
      },
    ],
  },
  {
    month: '2026-11',
    summary: 'Cards, turntables, and a bandstand with a little more swing',
    items: [
      {
        title: 'Signature colours for Lindy Hop, Blues, and Balboa',
        description:
          'Cards, chips, and 78 record labels now dress Lindy Hop in Savoy red, Blues in ballroom blue, and Balboa in harbor teal so you can spot your style across the schedule at a glance.',
      },
      {
        title: 'A 78 in the run-out groove on missing pages, and a bass on empty searches',
        description:
          'Mistyped links now land on a spinning 78 stuck in its last groove (give the needle a nudge), and empty filter searches rest an upright bass on the bandstand that plucks a note when you tap it.',
      },
      {
        title: 'Spinning records, perforated stubs, and sprung floorboards',
        description:
          'Event cards now feature style-tinted 78 record labels that spin with floating notes while a dance is happening right now, perforated tear-off ticket footers, and danceability bars that ripple when lifted.',
      },
      {
        title: 'The logo dances when you click it',
        description:
          'Click the orange note in the top corner to head home and it does a little rock step while a couple of notes float out.',
      },
      {
        title: 'Find the best dance floors',
        description:
          'A new Danceability switch in the filters shows only nights at proper dance studios with sprung floors, and sits next to a matching All / Live switch for live music.',
      },
    ],
  },
  {
    month: '2026-10',
    summary: 'Live bands and DJ nights at a glance',
    items: [
      {
        title: 'Ticket stubs for bands, record sleeves for DJs',
        description:
          'Event cards now show what is playing at a glance — a stamped, perforated ticket when a band is on stage, a record half out of its sleeve when a DJ is spinning — so you can spot the kind of night you want before reading a word.',
      },
    ],
  },
  {
    month: '2026-09',
    summary: 'Taster classes get their own tag',
    items: [
      {
        title: 'Taster classes stand out from the schedule',
        description:
          'A one-off class before the main event — like a musicality taster ahead of a jam — now gets its own badge with the start time, instead of being buried in the description.',
      },
    ],
  },
  {
    month: '2026-07',
    summary: 'Dark mode, organizer intake, and a big polish pass',
    items: [
      {
        title: 'The site speaks Swedish',
        description:
          'An EN / SV switch in the header puts the whole interface — filters, dates, badges and buttons — into Swedish, and remembers your choice. Event descriptions stay in whatever language the organizer wrote them in.',
      },
      {
        title: 'Contributors wall',
        description:
          'The About page now has a collapsed "Contributors" section crediting everyone who has built and maintained the site.',
      },
      {
        title: 'Dark mode',
        description:
          'A sun/moon toggle in the header switches the whole site to a warm after-midnight palette, and remembers the choice on your next visit.',
      },
      {
        title: 'Organizers can submit their own events',
        description:
          'Submissions from the event form now become pull requests automatically, so a maintainer only has to review and merge them.',
      },
      {
        title: 'Report wrong information',
        description:
          'Every listing has a flag button that opens a short correction form and sends us the event details along with your answer.',
      },
      {
        title: 'Redesigned event cards',
        description:
          'Cards now show the facts that decide your evening — time, venue, price, live band or DJ — without a tap, with the organizer description tucked into an expander.',
      },
      {
        title: 'Dancefloor types on venues',
        description:
          'Venues say whether you are dancing in a studio, a hall, a bar, or outdoors, so you know what shoes to bring.',
      },
      {
        title: 'Easier to find, easier to use',
        description:
          'A sitemap, canonical links, and structured metadata help search engines surface events, while a keyboard shortcut for search, better focus handling, and a proper heading order make the site friendlier to navigate.',
      },
    ],
  },
  {
    month: '2026-06',
    summary: 'The site launches and the schedule becomes self-maintaining',
    items: [
      {
        title: 'Stockholm Swing launches',
        description:
          'One page listing every Lindy Hop, Balboa, Blues, and Shag social, workshop, and jam in the city, filterable by style, day, and live music.',
      },
      {
        title: 'Calendar subscription',
        description:
          'Subscribe once and the whole schedule appears in your calendar app, or download a single event with "Add to calendar".',
      },
      {
        title: 'Shareable event links',
        description:
          'Every event has its own page with a share button, and links unfurl with a branded preview card in chats and social feeds.',
      },
      {
        title: 'Cards that answer the real questions',
        description:
          'Price, beginner class, live band versus DJ, and cancellations moved out of organizer prose and onto the card itself.',
      },
      {
        title: 'Listings update themselves overnight',
        description:
          'Nightly checks of venue pages propose new and changed events for review, so the schedule stays current without anyone retyping it.',
      },
      {
        title: 'Add the site to your home screen',
        description:
          'Stockholm Swing installs like an app on phones, opening straight to this week without a browser bar.',
      },
    ],
  },
];
