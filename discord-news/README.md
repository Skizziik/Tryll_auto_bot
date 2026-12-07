# Discord News

Posts news to the Tryll Engine Discord server in the community format from David
(`news-post-examples.md`: bold headline only, masked links `[Text](<url>)`, `-# Source:` last line,
one short question, no emoji / headings / italics). Every post goes through manual approval first.

## How it works

```
11:00 and 18:00 (Rome) + More news / /news
  stories (Telegram news bot, already deduped)  ─┐
  discord_sources (gaming + industry RSS)        ─┴─► Claude Sonnet 5.5 picks ONE item (or none),
                                                      writes the post in template 1-5 (6 = weekly roundup)
  ─► format check (code) + article image (og:image)
  ─► draft card with Publish / More news / Delete in #industry-news-test
  ─► Publish: test channel = the draft itself turns into the clean post;
              live = card posted to #industry-news, draft becomes "Published to #industry-news by X"
     More news: one more draft now (current draft stays)
     Delete: draft deleted, this news is never suggested again (status 'deleted')
  /news (slash command): make a draft right now
```

- Automatic: two drafts a day, 11:00 and 18:00 Rome (none if nothing is good enough). Weekly roundup is OFF
  (Weekly Schedule node disabled; the user does not want it in Discord).
  On demand: More news / `/news`. Anti-spam: one search per 30 s (static data in Buttons > Decide); extra presses get a private "already looking" reply.
  Nothing good found on demand -> a silent "No fresh news worth a post right now" line. On schedule it stays quiet.
- Variety: 72 h window, max 10 items per feed, Claude avoids the category of the two latest drafts and the site of the latest one.
- Image: a photo from a post on X embedded in the article (official key art, full size, via api.fxtwitter.com) if there is one;
  otherwise the article's og:image. Sites like IGN only give a cropped header image.
- Publishing is David's call (community manager); Max only tests.
- Format check results are shown under the draft (`Format check: OK` or the list of problems).
- Anyone who sees #industry-news-test can press the buttons; `/news` is for admins. The channel is private but every
  Administrator role sees it (Discord rule). Drafts are sent silent (flag 4096: no push/desktop notification); while
  TARGET_CHANNEL is the test channel, published cards are silent too.
- Card label shows category · site · article date (from the feed / the Telegram bot's first_sent).
- Card = Discord Components V2: one container with accent colour by category (AI in games, Gaming, Dev tools, AI, Industry),
  small category label, big article image, the post text, divider, source line, "Read on <site>" button.
- Mix like David's templates: about half AI news (1-2: AI in games, fun AI tools/demos, notable models), about half gaming (3-4), sometimes other (5: engines, hardware, industry). After a gaming draft the bot prefers AI and the other way round.
- Not posted: Google News redirect links, competitors' AI-NPC products, funding/layoffs/lawsuits, opinion pieces.
- Topics already drafted in the last 14 days are not repeated.

## n8n (folder **Discord News**)

| Workflow | ID | What |
|---|---|---|
| Discord News · Drafts | `l1fPHtp1se8qGtFl` | schedules, candidates, Claude, format check, draft to the test channel |
| Discord News · Preview | `KLbhrh75xP6w3GLH` | manual test: strict AI-in-games search (+ Bing News queries), top 5 cards to Skizzik's DM; touches nothing else |
| Discord News · Buttons | `nwXIdXJojRtAJqyK` | Discord interactions endpoint `/webhook/discord-news-interactions`: signature check, Publish / Skip |

Data tables: `discord_posts` (`8QMkYSu2fL5Yx6tw`: every draft and what happened to it),
`discord_sources` (`QtCltzPRlNTzYGXr`: gaming/industry RSS, `active` on/off). Reads `stories` (`QSazNbs9LfUBFQKc`)
of the Telegram news bot, never writes it. The Telegram bot (`TryllAuto Bot`) is not changed.

Code of the Code nodes: `src/` (same text as in n8n). `workflows/*.sdk.js` = first version (v1) snapshots; the live workflows in n8n are newer (v2 card, editors-only buttons). Code nodes in `src/` are current.

## Discord

- Server TryllEngine `1386706349387153538`.
- Test channel: **#industry-news-test** `1578016567084716293` (private: admins only).
- Real channel: **#industry-news** `1407047528725086208`.
- App / bot: **Tryll News**, application ID `1578017990069452871`. Interactions Endpoint URL =
  `https://tryllenginemain.app.n8n.cloud/webhook/discord-news-interactions`.
- n8n credential for the bot: **Discord Bot (Tryll News)** `PBCHqYpukwKvjOqu`, Header Auth `Authorization: Bot <token>` (token lives only in n8n).

## Go live (after testing)

1. In **Discord News · Buttons** → node `Decide` → `TARGET_CHANNEL = '1407047528725086208'` (now `1578016567084716293`, the test channel), publish the workflow.
2. Give the bot Send Messages in #industry-news.
Drafts keep coming to #industry-news-test; only the published copy goes to #industry-news.

## Sources

Add a row to `discord_sources` (`name`, `feed_url`, `kind` = gaming / industry, `active` = true).
AI news comes from the Telegram bot's `news_sources` / `stories`.
Discord feeds now (21, incl. The Verge AI and Ars Technica AI): RPS, PC Gamer, Gematsu, Eurogamer, IGN, The Verge, GamesRadar, Kotaku, GameSpot (gaming); GamesIndustry.biz, Game Developer, 80.lv, GamesBeat (industry); Unreal Engine, Godot (dev). Check `discord_sources` for the live list.

## Status

- 2026-12-03: tested end to end in #industry-news-test (draft → Publish → clean post, row marked `published`). Drafts workflow published: drafts arrive every day at 11:00 Rome, weekly roundup on Friday 15:00.
- 2026-12-03 (v2): card with image, games-first selection, 4 more gaming feeds (Eurogamer, IGN, The Verge, 80.lv), Publish / Another one / Skip with draft cleanup, `/news` command.
- 2026-12-03 (v2.1): buttons open to everyone, silent drafts, article date on the card.
- 2026-12-03 (v2.2): buttons Publish / More news / Delete (clearer; Publish no longer duplicates in the test channel).
- 2026-12-03 (v2.3): More news cooldown, no-news message, 72 h + variety rule, 6 more feeds, key art from embedded X posts.
- 2026-12-03 (v2.4): two drafts a day (11:00, 18:00), weekly roundup off, AI/gaming mix, cooldown 30 s, +2 AI feeds.
- 2026-12-03: Sasha's direction: ONLY AI in games, very relevant, post little. Preview workflow built to test the strict filter before it goes live.
- 2026-12-03: scheduled drafts PAUSED (Daily Schedule node disabled, published) until the strict AI-in-games filter is approved. More news and /news still work. To resume: enable Daily Schedule in Drafts and publish.
- 2026-12-03: test channel cleaned (all Tryll News bot messages deleted via 'One-off: clean test channel' HdHGIvMEqtjNDH2D). Preview v2: no crypto/blockchain, no anti-AI framing, image required, official feeds (Unity, Xbox Wire, PlayStation Blog, NVIDIA Dev), 'Original:' link to the primary source when the article links one.
- 2026-12-03: decision: small open AI models that can run on-device (e.g. Olmicro) stay in the strict filter.
- 2026-12-03 (v3, LIVE): Drafts now use the strict filter from the preview: ONLY AI in games, AI must be the main point, no crypto/blockchain,
  no anti-AI framing, official feeds + Bing News queries, Claude ranks up to 3 picks, the first one WITH an image becomes the draft,
  'Original:' link to the primary source when the article links one. No good news -> no draft. Schedule 11:00 + 18:00 Rome is back on.
  Unity Spark draft was put into #industry-news-test by hand ('One-off: Unity Spark draft' vFFQMvi13WQ7gGeu).
- 2026-12-07: Publish / Delete now answer the person who pressed with a private message (in the test channel Publish only changes the draft in place, which looked like nothing happened). First live publish: Minecraft Ender Dragon AI story, pressed by Niko.
- 2026-12-07: LIVE. Bot got View / Send / Embed in #industry-news (checked with an empty-message probe: 50006 = allowed). Publish now posts the card to #industry-news; the draft in #industry-news-test turns into 'Published to #industry-news by X'. Drafts still come only to the test channel.
