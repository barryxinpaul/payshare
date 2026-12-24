# Three directions

What the old version got right: the sums, the phone layout, five ways to split. What it lacked: a point of view. It looks like a well-made iOS settings screen, green and orange compete for attention, and adding one dinner on a phone takes four taps, eleven keystrokes and a switch between two keyboards.

The jobs that matter, in order: add an expense at the table before you forget, see who you owe, pay them.

## 1. Penny keeps the tab

A marmalade cat called Penny sits on your tab, the way cats sit on any piece of paper you're using. Her mood is your balance: asleep when you're square, staring when you owe, pleased with herself when you're owed. Home is one receipt with one number on it.

```
      /\_/\___
     ( -.- )   )~       You owe
  ___(_)_(_)__/____     $231.67
 |                 |    Penny remembers. Penny always remembers.
 | You owe         |
 | $231.67         |    Theo   Cabin weekend   $155.59  [Pay]
 | Theo      [Pay] |    Maya   Cabin weekend    $76.08  [Pay]
 | Maya      [Pay] |    - - - - - - - - - - - - - - - -
 '/\/\/\/\/\/\/\/\/'    You're owed $155.00   Priya   [Nudge]
```

Adding an expense opens on a number pad. Amount, one tap for what it was, done.

- Good: a character with a reason to exist, since the mood carries information. A joke that explains itself (Canada got rid of the penny, we kept ours). One accent colour that comes from the cat.
- Risk: cute can get in the way. She stays out of the forms and never makes an error message harder to read.

## 2. The till roll

The whole app is one long strip of receipt paper. Each expense prints onto the end. Monospaced type, dotted leaders, a tear line where people settled up.

```
  DINNER .............. 42.50
    NORA PAID   4 WAYS  10.63
  GAS ................. 62.40
  - - - - - - - - - - - - - -
  THEO PAID NORA        20.00
```

- Good: strong look, almost no interface.
- Risk: it answers "what happened" better than "what do I owe". Narrow type is hard to read at a table, and it's a style without a voice.

## 3. The jar

Everyone's balance is a jar. Expenses drop coins in, payments tip them out, and the fullest jar is who should be paid next.

```
   |~~~~|   |    |   |~~~~|
   |oooo|   |  o |   | oo |
   |oooo|   | oo |   | oo |
    Maya     You      Theo
```

- Good: you understand a group in one look.
- Risk: coins can't show cents, two currencies need two sets of jars, and it's fun to look at without making anything faster.

## Choosing: Penny

Direction 1 is the only one where the idea does a job on the screen people open most. The till roll's best part, a paper receipt with a torn edge, becomes the thing Penny sits on. The jar doesn't survive a trip with three currencies.

Rules that follow from it:

- One accent, marmalade, for the button you probably want and for money you owe. Money coming to you is plain ink. Words always say which way it goes, so colour never carries it alone.
- One big number per screen.
- Penny talks on Home, empty screens and confirmations. Forms, errors and anything about deleting are plain.
- The number pad is part of the app, so adding an expense never waits for a keyboard to slide up or swap layouts.
- No dark mode. The old version didn't have one, and it isn't part of this change.
