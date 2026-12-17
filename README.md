# nomono

Your own audiobooks, on every device, online or off. Next.js 16, Neon (Postgres, Auth, Object Storage), Tailwind 4.

    pnpm install
    cp .env.example .env.local      # fill it in
    pnpm db:migrate
    node scripts/storage-check.mjs  # sets the bucket's CORS rule and tests it
    pnpm dev                        # port 3005, or the next free one

Offline use only works in a production build: `pnpm build && pnpm start -p 3005`.

## How it fits together
- **Audio** goes straight between the browser and a private Neon bucket, over signed links. It never passes through the server. Uploads go in 16 MB parts (`src/lib/upload.ts`).
- **Postgres** holds books, chapters, covers, places and bookmarks (`src/db/schema.ts`).
- **Only on this device** (`books.cloud = false`): picked files are copied straight into the browser's storage and never uploaded. Postgres still keeps the title, chapters, cover, place and bookmarks, so choosing the same file again (matched by size) carries on where it was. On an iPhone this is only safe from the Home Screen app: Safari deletes a site's files after a week without use.
- **On the device**, downloads live in the browser's private file storage (`src/lib/downloads.ts`), and a service worker keeps the app itself (`public/sw.js`). Offloading deletes only the device's copy.
- **The player** lives outside React (`src/lib/player.ts`). Positions are seconds from the start of the book, however many files it has.
- **Between devices** the newest place wins. What's done offline is kept and sent later.
- **Series** come from the file's tags, from what you type, or else from Audible's public catalogue (`src/lib/series-lookup.ts`). Only the title and author are sent, by the server, once per book.
- **Themes** are in `src/lib/themes.ts`: Aluminium, See-through and Rugged. Their materials are in `public/surfaces`; `scripts/surfaces.py` draws the metal and the paint.

## Before it goes online
- Set `ALLOWED_EMAILS`, or anyone who finds it can sign up and fill the storage.
- Add the site's address to Neon Auth's trusted domains.
- Neon's free plan includes 5 GB of storage and 5 GB of traffic a month; streams and downloads both count. Past the traffic limit Neon suspends the project, sign-in included, until the next billing period.
- `STORAGE_LIMIT_GB` is where uploads stop. When the library is full, books can be deleted from the upload window or under Settings, Manage books.

## Credits
Atkinson Hyperlegible Next and Mono (SIL OFL). Icons by Phosphor (MIT).
