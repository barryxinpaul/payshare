# The redesign, before and after

Why it looks like this: [directions.md](directions.md).

## What it costs to do each job

Phone, 390 × 844:

| Task | Taps | Characters | Scrolls | Script seconds |
|---|---|---|---|---|
| Create a group and add 2 friends | 6 → **3** | 41 → 42 | 1 → 0 | 18.1 → 16.6 |
| Add a $42.50 dinner, split equally | 4 → **3** | 11 → 5 | 0 → 0 | 7.5 → 5.5 |
| Add an $84 dinner split by 3 items | 16 → **9** | 14 → 8 | 0 → 0 | 19.1 → 12.4 |
| See what I owe, and to whom | 1 → **0** | 0 → 0 | 0 → 0 | 1.6 → 0.6 |
| Settle up with one friend | 3 → **2** | 0 → 0 | 1 → 0 | 3.5 → 2.6 |

Laptop, 1440 × 900:

| Task | Taps | Characters | Scrolls | Script seconds |
|---|---|---|---|---|
| Create a group and add 2 friends | 6 → **3** | 41 → 42 | 1 → 0 | 17.9 → 15.5 |
| Add a $42.50 dinner, split equally | 4 → **3** | 11 → 5 | 0 → 0 | 7.2 → 5.0 |
| Add an $84 dinner split by 3 items | 16 → **9** | 14 → 8 | 0 → 0 | 18.7 → 11.5 |
| See what I owe, and to whom | 1 → **0** | 0 → 0 | 0 → 0 | 1.4 → 0.6 |
| Settle up with one friend | 3 → **2** | 0 → 0 | 0 → 0 | 3.4 → 2.5 |

Both versions ran on the same sample data with the same script, `scripts/measure.py`. A tap is a press on a control. A character is a key typed, on the phone's keyboard or the app's own number pad. Seconds are how long the script took at a fixed pace of 0.8 s before each tap and 0.25 s per character. They are good for comparing the two versions, and are not times from real people.

Creating a group takes one more character than before: a space between the two emails instead of a tap on Add.

## What changed

- **Home** answers one question. The biggest thing on it is what you owe, then who to, with Pay beside each name. Before, Home had the total and the names were on another page.
- **Adding an expense** opens on the amount, with a number pad built in, so no keyboard slides up. One tap names it and files it. Everything is on one screen. Leave the name out and it goes down as a mystery expense.
- **Splitting by item** starts with everyone sharing each item. Tap names only when that isn't true. Next item puts you straight into the next price.
- **Settling up** is one screen with the details to copy and one button that never scrolls away. Recorded one by mistake? Undo it from the message, or tap the payment in the list to remove it. There was no way to do either before.
- **A new group** needs a name and some emails. Paste them all at once. Icon, cover and currency are still there, one tap down.
- **Penny** is asleep when you're square, stares when you owe and is pleased when you're owed.

Every feature in the README is still here. `scripts/features.py` walks all of them on a phone and a laptop.

## Pictures

Before on the left, after on the right. All names are made up.

![What I owe](shots/phone-owe.png)
![Adding an expense](shots/phone-equal.png)
![Splitting by item](shots/phone-items.png)
![Settling up](shots/phone-settle.png)
![A new group](shots/phone-group.png)
![On a laptop](shots/laptop.png)

## Not tested

- A real iPhone or Android phone. This was Chrome at phone size. The number pad relies on `inputmode="none"` to keep the system keyboard away.
- Sign-in, photo upload and live data against a real Supabase project.
