/* ============================================================
   CodeVent Labs — Python course content, Unit 4
   Lists and loops: many values in one name, walking a list with
   for, and controlling a loop with while, break and continue.

   Same lesson shape as lessons.js: intro cards then questions,
   with choice and type answers. Loaded after lessons.js, it merges
   into the LESSONS map the player reads.
   ============================================================ */

Object.assign(LESSONS, {
    /* ---------------- UNIT 4 · LESSON 1 ---------------- */
    'l4-1': {
        title: 'Many Values, One Name',
        icon: 'package',
        blurb: 'Put lots of values in a list, then pick them out by position.',

        intro: [
            {
                icon: 'package',
                title: 'A row of boxes',
                text: [
                    'A variable holds one value. A list holds many values in order, under one name.',
                    'Write them inside square brackets, separated by commas.'
                ],
                code: 'scores = [90, 75, 88]\nprint(scores)',
                output: '[90, 75, 88]'
            },
            {
                icon: 'ruler',
                title: 'Counting starts at 0',
                text: [
                    'Each value has a position called an index. The first value is at index 0, the second at 1, and so on.',
                    'Square brackets after the name pick one value out.'
                ],
                code: 'scores = [90, 75, 88]\nprint(scores[0])\nprint(scores[2])',
                output: '90\n88'
            },
            {
                icon: 'sparkles',
                title: 'Counting from the end',
                text: [
                    'A negative index counts backwards from the end. -1 is the last value, -2 the one before it.',
                    'This is handy when you know you want the newest item without knowing how long the list is.'
                ],
                code: 'scores = [90, 75, 88]\nprint(scores[-1])',
                output: '88'
            },
            {
                icon: 'calculator',
                title: 'Growing a list',
                text: [
                    'Lists can change. .append(value) adds a new value to the end, and len() tells you how many are inside.',
                    'len() is not just for lists — it also counts the characters in a string.'
                ],
                code: 'scores = [90]\nscores.append(100)\nprint(scores)\nprint(len(scores))',
                output: '[90, 100]\n2'
            },
            {
                icon: 'circle-alert',
                title: 'Staying in bounds',
                text: [
                    'A list of three values has indexes 0, 1 and 2. Asking for index 3 does not give you nothing — it stops the program with an IndexError.',
                    'Check with len() when you are not sure how many values there are.'
                ],
                code: 'scores = [90, 75, 88]\nprint(scores[3])',
                output: 'IndexError: list index out of range'
            }
        ],

        questions: [
            {
                type: 'choice',
                prompt: 'What does this code show?',
                code: 'pets = ["cat", "dog", "fish"]\nprint(pets[1])',
                options: ['dog', 'cat', 'fish', 'Error'],
                answer: 0,
                explain: 'Index 0 is cat, so index 1 is the second value: dog.'
            },
            {
                type: 'type',
                prompt: 'What does this code show? Type it exactly.',
                code: 'nums = [5, 10, 15]\nprint(nums[0])',
                answers: ['5'],
                placeholder: 'Type the output…',
                explain: 'The first value sits at index 0, so nums[0] is 5.'
            },
            {
                type: 'choice',
                prompt: 'What does this code show?',
                code: 'nums = [5, 10, 15]\nprint(nums[-1])',
                options: ['15', '5', '10', 'Error'],
                answer: 0,
                explain: 'A negative index counts from the end, and -1 always means the last value: 15.'
            },
            {
                type: 'type',
                prompt: 'What number does this print?',
                code: 'nums = [4, 8, 12, 16]\nprint(len(nums))',
                answers: ['4'],
                placeholder: 'Type a number…',
                explain: 'len() counts the values in the list. There are four of them.'
            },
            {
                type: 'choice',
                prompt: 'What does this code show?',
                code: 'items = [1, 2]\nitems.append(3)\nprint(items)',
                options: ['[1, 2, 3]', '[1, 2]', '3', 'Error'],
                answer: 0,
                explain: '.append(3) adds 3 to the end, so the list becomes [1, 2, 3].'
            },
            {
                type: 'choice',
                prompt: 'Oh no, this code has a bug! What goes wrong?',
                code: 'colors = ["red", "green"]\nprint(colors[2])',
                options: [
                    'There is no index 2 — the list only has indexes 0 and 1',
                    'colors should be written in capitals',
                    'Square brackets only work on numbers',
                    'Nothing, it prints green'
                ],
                answer: 0,
                explain: 'Two values means valid indexes are 0 and 1. Asking for 2 raises an IndexError.'
            },
            {
                type: 'type',
                prompt: 'Your turn! Make a list of the numbers 1, 2 and 3 called nums.',
                answers: ['nums = [1, 2, 3]', 'nums = [1,2,3]'],
                isCode: true,
                placeholder: 'Type your code…',
                explain: 'Square brackets hold a list: nums = [1, 2, 3].'
            },
            {
                type: 'choice',
                prompt: 'What does this code show?',
                code: 'letters = ["a", "b", "c"]\nprint(letters[-2])',
                options: ['b', 'c', 'a', 'Error'],
                answer: 0,
                explain: '-1 is c and -2 is one step further back: b.'
            },
            {
                type: 'type',
                prompt: 'What does this code show? Type it exactly.',
                code: 'scores = [90, 75]\nscores.append(100)\nprint(scores[-1])',
                answers: ['100'],
                placeholder: 'Type the output…',
                explain: '100 is appended to the end, and -1 picks the last value, so 100 is printed.'
            }
        ]
    },

    /* ---------------- UNIT 4 · LESSON 2 ---------------- */
    'l4-2': {
        title: 'Walk the Whole List',
        icon: 'refresh-cw',
        blurb: 'Use a for loop to visit every value in a list, one at a time.',

        intro: [
            {
                icon: 'refresh-cw',
                title: 'Every item, in turn',
                text: [
                    'A for loop over a list gives you each value in order, one pass at a time.',
                    'Name the current value after for, then in, then the list. The body is indented.'
                ],
                code: 'for pet in ["cat", "dog"]:\n    print(pet)',
                output: 'cat\ndog'
            },
            {
                icon: 'calculator',
                title: 'Collecting a total',
                text: [
                    'Start a variable at 0 before the loop, then add to it inside the loop. When the loop ends, the variable holds the total.',
                    'This pattern — start empty, add in the loop, print after — works for sums, counts and building text.'
                ],
                code: 'total = 0\nfor n in [3, 4, 5]:\n    total = total + n\nprint(total)',
                output: '12'
            },
            {
                icon: 'package',
                title: 'Building a new list',
                text: [
                    'You can also start with an empty list and append inside the loop, so the new list grows one value per pass.',
                    'The original list is untouched; you are making a second one.'
                ],
                code: 'doubles = []\nfor n in [1, 2, 3]:\n    doubles.append(n * 2)\nprint(doubles)',
                output: '[2, 4, 6]'
            },
            {
                icon: 'ruler',
                title: 'Index and value together',
                text: [
                    'Sometimes you need the position as well as the value. range(len(items)) gives every index in turn.',
                    'Here items[i] fetches the value at that index. Read it as "the item at position i".'
                ],
                code: 'items = ["a", "b"]\nfor i in range(len(items)):\n    print(i, items[i])',
                output: '0 a\n1 b'
            }
        ],

        questions: [
            {
                type: 'choice',
                prompt: 'What does this code show?',
                code: 'for fruit in ["apple", "pear"]:\n    print(fruit)',
                options: ['apple then pear', 'pear then apple', 'apple pear on one line', 'Error'],
                answer: 0,
                explain: 'The loop visits the list in order, so apple is printed first and pear second, on separate lines.'
            },
            {
                type: 'type',
                prompt: 'What number does this print?',
                code: 'total = 0\nfor n in [2, 3, 4]:\n    total = total + n\nprint(total)',
                answers: ['9'],
                placeholder: 'Type the output…',
                explain: 'total grows 0 → 2 → 5 → 9, so 9 is printed after the loop.'
            },
            {
                type: 'choice',
                prompt: 'What does this code show?',
                code: 'for n in [1, 2]:\n    print(n * 10)',
                options: ['10 then 20', '1 then 2', '20 then 10', 'Error'],
                answer: 0,
                explain: 'The loop runs twice, printing 1 * 10 and then 2 * 10 on separate lines.'
            },
            {
                type: 'choice',
                prompt: 'What does this code show?',
                code: 'new = []\nfor n in [5, 6]:\n    new.append(n + 1)\nprint(new)',
                options: ['[6, 7]', '[5, 6]', '11', 'Error'],
                answer: 0,
                explain: 'Each pass adds one more value to the new list: 6 goes in, then 7, so [6, 7].'
            },
            {
                type: 'type',
                prompt: 'How many times does this loop run? Type the number.',
                code: 'for letter in ["a", "b", "c", "d"]:\n    print(letter)',
                answers: ['4'],
                placeholder: 'Type a number…',
                explain: 'The loop makes one pass per value, and there are four values.'
            },
            {
                type: 'choice',
                prompt: 'Oh no, this code has a bug! What is wrong?',
                code: 'for n in [1, 2, 3]\n    print(n)',
                options: [
                    'The for line is missing its colon',
                    'n should be called number',
                    'A list cannot be printed in a loop',
                    'Nothing, it works fine'
                ],
                answer: 0,
                explain: 'A for line opens a block, so it needs a colon at the end: for n in [1, 2, 3]:'
            },
            {
                type: 'type',
                prompt: 'What does this code show? Type it exactly.',
                code: 'for word in ["Hi", "there"]:\n    print(word)',
                answers: ['Hi\nthere'],
                placeholder: 'Type the output…',
                explain: 'Two values means two lines of output, one after the other.'
            },
            {
                type: 'choice',
                prompt: 'What does this code show?',
                code: 'items = ["a", "b"]\nfor i in range(len(items)):\n    print(items[i])',
                options: ['a then b', '0 then 1', 'a b on one line', 'Error'],
                answer: 0,
                explain: 'range(len(items)) gives 0 and 1, and items[i] turns those indexes back into a and b.'
            },
            {
                type: 'type',
                prompt: 'What number does this print?',
                code: 'count = 0\nfor n in [4, 4, 4]:\n    count = count + 1\nprint(count)',
                answers: ['3'],
                placeholder: 'Type the output…',
                explain: 'This counts the passes, not the values: three values means count ends at 3.'
            }
        ]
    },

    /* ---------------- UNIT 4 · LESSON 3 ---------------- */
    'l4-3': {
        title: 'While, Break, Continue',
        icon: 'toggle-right',
        blurb: 'Repeat while something is true, and steer a loop with break and continue.',

        intro: [
            {
                icon: 'refresh-cw',
                title: 'Repeat while it is true',
                text: [
                    'A while loop repeats as long as its question stays True. It asks again before every pass.',
                    'Something inside the loop must change, or the question never becomes False and the loop runs forever.'
                ],
                code: 'n = 3\nwhile n > 0:\n    print(n)\n    n = n - 1',
                output: '3\n2\n1'
            },
            {
                icon: 'eye',
                title: 'The infinite loop trap',
                text: [
                    'If you forget to change the value, the condition stays True and the program never moves on. It looks frozen.',
                    'The fix is to update the value inside the loop, usually the same counter the question checks.'
                ],
                code: 'n = 3\nwhile n > 0:\n    print(n)',
                output: '3\n3\n3\n… forever'
            },
            {
                icon: 'zap',
                title: 'break leaves early',
                text: [
                    'break stops the loop immediately and jumps to the first line after it.',
                    'This is how you search for something: keep looping, and break the moment you find it.'
                ],
                code: 'for n in range(10):\n    if n == 2:\n        break\n    print(n)',
                output: '0\n1'
            },
            {
                icon: 'refresh-cw',
                title: 'continue skips one pass',
                text: [
                    'continue skips the rest of the body for the current value and moves on to the next one.',
                    'The loop itself keeps going — only that one pass is cut short.'
                ],
                code: 'for n in range(4):\n    if n == 1:\n        continue\n    print(n)',
                output: '0\n2\n3'
            },
            {
                icon: 'check',
                title: 'for or while?',
                text: [
                    'Use for when you know what you are walking through: a list, a range, a string.',
                    'Use while when you are waiting for something to change and you do not know how many passes it will take.'
                ],
                code: 'ready = False\nwhile not ready:\n    ready = input("Ready? ") == "yes"'
            }
        ],

        questions: [
            {
                type: 'choice',
                prompt: 'What does this code show?',
                code: 'n = 2\nwhile n > 0:\n    print(n)\n    n = n - 1',
                options: ['2 then 1', '1 then 2', '2 then 1 then 0', 'It never stops'],
                answer: 0,
                explain: 'n starts at 2, prints, then drops to 1. Next pass prints 1 and n becomes 0, so the loop stops.'
            },
            {
                type: 'type',
                prompt: 'How many times does this loop print Hi? Type the number.',
                code: 'n = 0\nwhile n < 3:\n    print("Hi")\n    n = n + 1',
                answers: ['3'],
                placeholder: 'Type a number…',
                explain: 'n takes the values 0, 1 and 2 before it reaches 3, so the body runs three times.'
            },
            {
                type: 'choice',
                prompt: 'Oh no, this code never stops! Why?',
                code: 'n = 5\nwhile n > 0:\n    print(n)',
                options: [
                    'n never changes, so the condition stays True',
                    'print cannot be used in a while loop',
                    'The condition should be n < 0',
                    'Nothing, it stops after five passes'
                ],
                answer: 0,
                explain: 'Nothing inside the loop changes n. It stays 5, the question stays True, and the loop repeats forever.'
            },
            {
                type: 'choice',
                prompt: 'What does this code show?',
                code: 'for n in range(5):\n    if n == 3:\n        break\n    print(n)',
                options: ['0 then 1 then 2', '0 1 2 3', '3 only', '0 through 4'],
                answer: 0,
                explain: 'The loop prints 0, 1 and 2. When n reaches 3 the break stops everything before that print.'
            },
            {
                type: 'choice',
                prompt: 'What does this code show?',
                code: 'for n in range(5):\n    if n == 2:\n        continue\n    print(n)',
                options: ['0 then 1 then 3 then 4', '0 then 1 then 2 then 3 then 4', '0 then 1', 'Error'],
                answer: 0,
                explain: 'continue skips only the pass where n is 2, so 2 is missing and the other four are printed.'
            },
            {
                type: 'type',
                prompt: 'What does this code print last? Type it exactly.',
                code: 'total = 0\nn = 1\nwhile n <= 3:\n    total = total + n\n    n = n + 1\nprint(total)',
                answers: ['6'],
                placeholder: 'Type the output…',
                explain: 'The loop adds 1, 2 and 3, so total reaches 6 and that is what gets printed.'
            },
            {
                type: 'choice',
                prompt: 'Which loop should you use when you know how many times to repeat?',
                options: ['for', 'while', 'break', 'if'],
                answer: 0,
                explain: 'A for loop walks a known collection or range. while is for when you cannot say in advance how many passes are needed.'
            },
            {
                type: 'choice',
                prompt: 'What does this code show?',
                code: 'n = 0\nwhile n < 2:\n    print("run")\n    n = n + 1\nprint("done")',
                options: ['run, run, then done', 'run then done', 'done only', 'It never stops'],
                answer: 0,
                explain: 'The loop runs twice for n = 0 and n = 1. The last print is outside the loop, so it runs once afterwards.'
            },
            {
                type: 'type',
                prompt: 'Your turn! Type the keyword that stops a loop immediately.',
                answers: ['break'],
                isCode: true,
                placeholder: 'Type the keyword…',
                explain: 'break leaves the loop at once, skipping any passes that would have come next.'
            }
        ]
    },

    /* ---------------- UNIT 4 · PRACTICE ---------------- */
    'practice-u4': {
        title: 'Lists & Loops Workout',
        icon: 'zap',
        blurb: 'Ten mixed questions on lists, indexing and loops. No new ideas, just reps.',
        xp: 20,

        intro: [
            {
                icon: 'zap',
                title: 'Practice time',
                text: [
                    'Everything here comes from Unit 4: list indexes, len(), append, for over a list, and while with break.',
                    'A wrong answer costs a heart and comes back at the end, so read each question twice.'
                ]
            }
        ],

        questions: [
            {
                type: 'choice',
                prompt: 'What does this code show?',
                code: 'nums = [7, 9, 11]\nprint(nums[2])',
                options: ['11', '9', '7', 'Error'],
                answer: 0,
                explain: 'Index 0 is 7, index 1 is 9, so index 2 is 11.'
            },
            {
                type: 'type',
                prompt: 'What does this code show? Type it exactly.',
                code: 'items = [1, 2, 3, 4]\nprint(items[-1])',
                answers: ['4'],
                placeholder: 'Type the output…',
                explain: '-1 always points at the last value, which is 4.'
            },
            {
                type: 'choice',
                prompt: 'What does this code show?',
                code: 'foods = ["rice"]\nfoods.append("dal")\nprint(foods)',
                options: ['["rice", "dal"]', '["dal"]', 'rice dal', 'Error'],
                answer: 0,
                explain: 'append adds to the end, so both values are in the list when it is printed.'
            },
            {
                type: 'type',
                prompt: 'What number does this print?',
                code: 'nums = [2, 4, 6]\nprint(len(nums) + nums[0])',
                answers: ['5'],
                placeholder: 'Type the output…',
                explain: 'len(nums) is 3 and nums[0] is 2, so 3 + 2 is 5.'
            },
            {
                type: 'choice',
                prompt: 'What does this code show?',
                code: 'total = 0\nfor n in [1, 2, 3, 4]:\n    total = total + n\nprint(total)',
                options: ['10', '4', '9', '1234'],
                answer: 0,
                explain: 'The loop adds every value: 1 + 2 + 3 + 4 = 10.'
            },
            {
                type: 'choice',
                prompt: 'What does this code show?',
                code: 'for n in [3, 1]:\n    print(n + 1)',
                options: ['4 then 2', '2 then 4', '4 then 1', 'Error'],
                answer: 0,
                explain: 'Each value gets 1 added: 3 + 1 is 4, then 1 + 1 is 2.'
            },
            {
                type: 'choice',
                prompt: 'Oh no, this code has a bug! What is wrong?',
                code: 'while n < 5:\n    print(n)',
                options: [
                    'n is never changed, so the loop never ends',
                    'while needs a colon after print',
                    'n should be written in capitals',
                    'Nothing, it works fine'
                ],
                answer: 0,
                explain: 'Nothing inside the loop changes n. If n starts below 5 it stays below 5, so the loop repeats forever.'
            },
            {
                type: 'type',
                prompt: 'How many numbers does this loop print? Type the number.',
                code: 'for n in range(5):\n    print(n)',
                answers: ['5'],
                placeholder: 'Type a number…',
                explain: 'range(5) hands out 0, 1, 2, 3 and 4 — five numbers.'
            },
            {
                type: 'choice',
                prompt: 'What does this code show?',
                code: 'for n in range(6):\n    if n == 1:\n        break\n    print(n)',
                options: ['0', '0 then 1', '1', '0 through 5'],
                answer: 0,
                explain: 'n is 0 on the first pass and prints. On the second pass n is 1, which breaks before printing.'
            },
            {
                type: 'type',
                prompt: 'Your turn! Type the code that adds 9 to the end of a list called nums.',
                answers: ['nums.append(9)'],
                isCode: true,
                placeholder: 'Type your code…',
                explain: 'nums.append(9) grows the list by one value at the end.'
            }
        ]
    },

    /* ---------------- UNIT 4 · QUIZ ---------------- */
    'trophy-u4': {
        title: 'Unit 4 Quiz',
        icon: 'trophy',
        blurb: 'The Unit 4 boss: 12 questions on lists, loops and loop control. Score 80% to pass.',
        pass: 80,
        xp: 40,
        doneTitle: 'Unit 4 complete!',

        intro: [
            {
                icon: 'trophy',
                title: 'Unit 4 Quiz',
                text: [
                    'Twelve questions from all three lessons: list indexes, growing and walking lists, and while with break and continue.',
                    'Score 80% or more to pass. A wrong answer costs a heart and comes back at the end.'
                ]
            }
        ],

        questions: [
            {
                type: 'choice',
                prompt: 'What does this code show?',
                code: 'letters = ["x", "y", "z"]\nprint(letters[0])',
                options: ['x', 'y', 'z', 'Error'],
                answer: 0,
                explain: 'Index 0 is always the first value, so x is printed.'
            },
            {
                type: 'type',
                prompt: 'What does this code show? Type it exactly.',
                code: 'nums = [10, 20, 30]\nprint(nums[-2])',
                answers: ['20'],
                placeholder: 'Type the output…',
                explain: '-1 is 30, so -2 is the value before it: 20.'
            },
            {
                type: 'type',
                prompt: 'What number does this print?',
                code: 'nums = [6, 7, 8, 9]\nprint(len(nums))',
                answers: ['4'],
                placeholder: 'Type a number…',
                explain: 'len() counts the values. There are four numbers in the list.'
            },
            {
                type: 'choice',
                prompt: 'What does this code show?',
                code: 'items = []\nitems.append("a")\nitems.append("b")\nprint(items)',
                options: ['["a", "b"]', '["b", "a"]', '[]', 'Error'],
                answer: 0,
                explain: 'The list starts empty, then a and b are added in that order.'
            },
            {
                type: 'choice',
                prompt: 'What does this code show?',
                code: 'total = 0\nfor n in [5, 5, 5]:\n    total = total + n\nprint(total)',
                options: ['15', '5', '3', '555'],
                answer: 0,
                explain: 'The loop adds 5 three times, so total ends at 15.'
            },
            {
                type: 'type',
                prompt: 'How many lines does this code print? Type the number.',
                code: 'for word in ["one", "two", "three"]:\n    print(word)',
                answers: ['3'],
                placeholder: 'Type a number…',
                explain: 'One line per value, and the list holds three values.'
            },
            {
                type: 'choice',
                prompt: 'What does this code show?',
                code: 'n = 0\nwhile n < 3:\n    print(n)\n    n = n + 1',
                options: ['0, 1, 2', '1, 2, 3', '0, 1, 2, 3', 'It never stops'],
                answer: 0,
                explain: 'The condition is checked before each pass, so 0, 1 and 2 are printed and the loop stops when n reaches 3.'
            },
            {
                type: 'choice',
                prompt: 'What does this code show?',
                code: 'for n in range(4):\n    if n == 2:\n        break\n    print(n)',
                options: ['0 then 1', '0 then 1 then 2', '2', '0 through 3'],
                answer: 0,
                explain: 'n = 0 and n = 1 print. At n = 2 the break fires before the print, so the loop ends there.'
            },
            {
                type: 'choice',
                prompt: 'What does this code show?',
                code: 'for n in range(4):\n    if n == 1:\n        continue\n    print(n)',
                options: ['0, 2, 3', '0, 1, 2, 3', '0', '1, 2, 3'],
                answer: 0,
                explain: 'Only the pass where n is 1 is skipped; the other three values print normally.'
            },
            {
                type: 'choice',
                prompt: 'Oh no, this code has a bug! What is wrong?',
                code: 'nums = [1, 2]\nprint(nums[2])',
                options: [
                    'There is no index 2 in a two-value list',
                    'nums must be written in capitals',
                    'print cannot show list values',
                    'Nothing, it prints 2'
                ],
                answer: 0,
                explain: 'A two-value list has indexes 0 and 1, so index 2 raises an IndexError.'
            },
            {
                type: 'type',
                prompt: 'What does this code show? Type it exactly.',
                code: 'new = []\nfor n in [2, 3]:\n    new.append(n * n)\nprint(new)',
                answers: ['[4, 9]'],
                placeholder: 'Type the output…',
                explain: 'The loop squares each value and appends it, so the list ends up as [4, 9].'
            },
            {
                type: 'choice',
                prompt: 'When is a while loop the better choice?',
                options: [
                    'When you do not know in advance how many passes you need',
                    'When you are walking a list of values',
                    'When you need to print something once',
                    'When the body never changes a value'
                ],
                answer: 0,
                explain: 'while is for repeating until a condition changes. Use for when you already know the values or the count.'
            }
        ]
    }
});
