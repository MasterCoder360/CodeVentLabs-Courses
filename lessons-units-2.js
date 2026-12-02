/* ============================================================
   CodeVent Labs — Python course content, Unit 2
   Unit 1 and the first Unit 2 lesson live in lessons.js; this file
   adds the rest of Unit 2: branches, loops, practice and the quiz.

   Same lesson shape as lessons.js: intro cards then questions,
   with choice and type answers. Loaded after lessons.js, it merges
   into the LESSONS map the player reads.
   ============================================================ */

Object.assign(LESSONS, {
    /* ---------------- UNIT 2 · LESSON 2 ---------------- */
    'l2-2': {
        title: 'Otherwise, Do This',
        icon: 'sliders-horizontal',
        blurb: 'Add else and elif so your program can handle more than one answer.',

        intro: [
            {
                icon: 'toggle-right',
                title: 'The other branch',
                text: [
                    'An if statement runs its block only when the answer is True. But what should happen when it is False?',
                    'Add else underneath. The else block runs only when the if was False, and one of the two always runs.'
                ],
                code: 'age = 10\nif age >= 13:\n    print("Teen")\nelse:\n    print("Kid")',
                output: 'Kid'
            },
            {
                icon: 'ruler',
                title: 'else asks no question',
                text: [
                    'else never takes a comparison, because it means "in every other case". It still ends with a colon, and its block is indented under it.',
                    'else sits at the same left edge as its if. If you indent it, Python thinks it belongs inside the if and complains.'
                ],
                code: 'if 3 > 5:\n    print("Yes")\nelse:\n    print("No")',
                output: 'No'
            },
            {
                icon: 'sliders-horizontal',
                title: 'More than two choices',
                text: [
                    'elif means "else if". It asks a new question, but only when everything above it was False.',
                    'You can stack as many elifs as you like. The first one that is True wins and the rest are skipped.'
                ],
                code: 'score = 75\nif score >= 90:\n    print("A")\nelif score >= 70:\n    print("B")\nelse:\n    print("C")',
                output: 'B'
            },
            {
                icon: 'eye',
                title: 'Order changes the answer',
                text: [
                    'Python reads the chain from top to bottom and stops at the first True. Put the strictest question first.',
                    'If you asked score >= 70 before score >= 90, a score of 95 would print B and never reach the A.'
                ],
                code: 'temp = 5\nif temp > 30:\n    print("Hot")\nelif temp > 15:\n    print("Warm")\nelif temp > 0:\n    print("Cold")\nelse:\n    print("Freezing")',
                output: 'Cold'
            }
        ],

        questions: [
            {
                type: 'choice',
                prompt: 'What does this code show?',
                code: 'x = 5\nif x > 10:\n    print("Big")\nelse:\n    print("Small")',
                options: ['Small', 'Big', 'Nothing at all', 'Error'],
                answer: 0,
                explain: '5 is not bigger than 10, so the if block is skipped and the else block runs instead.'
            },
            {
                type: 'choice',
                prompt: 'When does an else block run?',
                options: [
                    'Only when the if condition was False',
                    'Always, straight after the if',
                    'Only when the if condition was True',
                    'Only if there is also an elif'
                ],
                answer: 0,
                explain: 'else is the leftover case. It runs when the if did not, so the two blocks never both run.'
            },
            {
                type: 'type',
                prompt: 'What does this code show? Type it exactly.',
                code: 'age = 15\nif age >= 18:\n    print("Adult")\nelse:\n    print("Minor")',
                answers: ['Minor'],
                placeholder: 'Type the output…',
                explain: '15 is not at least 18, so the comparison is False and the else block prints Minor.'
            },
            {
                type: 'choice',
                prompt: 'Oh no, this code has a bug! What is wrong?',
                code: 'if 10 > 5:\n    print("Yes")\nelse\n    print("No")',
                options: [
                    'else is missing its colon',
                    'print should not be indented',
                    '10 > 5 is not a question Python can answer',
                    'Nothing, it works fine'
                ],
                answer: 0,
                explain: 'Every line that opens a block needs a colon, and else opens a block: else:'
            },
            {
                type: 'choice',
                prompt: 'What does this code show?',
                code: 'score = 95\nif score >= 70:\n    print("B")\nelif score >= 90:\n    print("A")',
                options: ['B', 'A', 'B then A', 'Error'],
                answer: 0,
                explain: 'The chain is read top to bottom. score >= 70 is already True for 95, so the elif is never even asked.'
            },
            {
                type: 'type',
                prompt: 'What does this code show?',
                code: 'score = 75\nif score >= 90:\n    print("A")\nelif score >= 70:\n    print("B")\nelse:\n    print("C")',
                answers: ['B'],
                placeholder: 'Type the output…',
                explain: '75 is below 90, so the first question fails. It is at least 70, so B is printed and C is skipped.'
            },
            {
                type: 'choice',
                prompt: 'Which keyword means "else if" in Python?',
                options: ['elif', 'elseif', 'else if', 'or'],
                answer: 0,
                explain: 'Python squashes it into one word: elif. It sits between the if and any final else.'
            },
            {
                type: 'choice',
                prompt: 'What does this code show?',
                code: 'num = 0\nif num > 0:\n    print("positive")\nelif num < 0:\n    print("negative")\nelse:\n    print("zero")',
                options: ['zero', 'positive', 'negative', 'Nothing at all'],
                answer: 0,
                explain: '0 is neither bigger nor smaller than 0, so both questions are False and the final else runs.'
            },
            {
                type: 'type',
                prompt: 'Your turn! Type a comparison that is True when lives is exactly 0.',
                answers: ['lives == 0'],
                isCode: true,
                placeholder: 'Type your code…',
                explain: 'Two equals signs compare: lives == 0. Put it after if, add a colon, and the block under it runs when lives hits zero.'
            }
        ]
    },

    /* ---------------- UNIT 2 · LESSON 3 ---------------- */
    'l2-3': {
        title: 'Loops That Repeat',
        icon: 'refresh-cw',
        blurb: 'Repeat a block with for and while instead of copying the same line over and over.',

        intro: [
            {
                icon: 'refresh-cw',
                title: 'Doing it again and again',
                text: [
                    'A loop repeats a block of code. Writing print("Hi") five times works, but a loop does the same job in two lines.',
                    'A for loop repeats once for each value it is given.'
                ],
                code: 'for i in range(3):\n    print("Hi")',
                output: 'Hi\nHi\nHi'
            },
            {
                icon: 'calculator',
                title: 'range() counts for you',
                text: [
                    'range(3) hands out the numbers 0, 1 and 2. It starts at 0 and stops just before the number you give it.',
                    'The name after for, here i, holds the current number on each trip around the loop.'
                ],
                code: 'for i in range(3):\n    print(i)',
                output: '0\n1\n2'
            },
            {
                icon: 'ruler',
                title: 'The loop body is indented',
                text: [
                    'Everything indented under the for line is inside the loop, so it runs every single time.',
                    'A line back at the left edge is outside the loop and runs once, after the repeating is done.'
                ],
                code: 'for i in range(2):\n    print("inside")\nprint("after")',
                output: 'inside\ninside\nafter'
            },
            {
                icon: 'toggle-right',
                title: 'while: repeat until False',
                text: [
                    'A while loop keeps repeating as long as its condition stays True. You usually change something inside the loop so it can stop.',
                    'Forget to change it and the condition never turns False, so the loop runs forever. Remember count = count - 1.'
                ],
                code: 'count = 3\nwhile count > 0:\n    print(count)\n    count = count - 1\nprint("Go!")',
                output: '3\n2\n1\nGo!'
            }
        ],

        questions: [
            {
                type: 'type',
                prompt: 'How many times does this loop print Hi? Type the number.',
                code: 'for i in range(5):\n    print("Hi")',
                answers: ['5'],
                placeholder: 'Type a number…',
                explain: 'range(5) hands out five numbers, 0 to 4, so the loop body runs five times.'
            },
            {
                type: 'choice',
                prompt: 'What numbers does this loop print?',
                code: 'for i in range(3):\n    print(i)',
                options: ['0, 1, 2', '1, 2, 3', '0, 1, 2, 3', '3, 2, 1'],
                answer: 0,
                explain: 'range() starts at 0 and stops just before 3, so i takes the values 0, 1 and 2.'
            },
            {
                type: 'choice',
                prompt: 'What does range(4) hand out?',
                options: ['0, 1, 2, 3', '1, 2, 3, 4', '0, 1, 2, 3, 4', 'Just 4'],
                answer: 0,
                explain: 'Four numbers, starting at 0: 0, 1, 2 and 3. The number you give is the count, not the last value.'
            },
            {
                type: 'type',
                prompt: 'What is the last number this loop prints?',
                code: 'for i in range(3):\n    print(i)',
                answers: ['2'],
                placeholder: 'Type a number…',
                explain: 'The loop stops before 3, so the final value of i is 2.'
            },
            {
                type: 'choice',
                prompt: 'What does this code show?',
                code: 'count = 2\nwhile count > 0:\n    print(count)\n    count = count - 1',
                options: ['2 then 1', '1 then 2', '2, 1, 0', 'Nothing at all'],
                answer: 0,
                explain: 'It prints 2, drops count to 1, prints 1, drops count to 0, and then 0 > 0 is False so the loop stops.'
            },
            {
                type: 'choice',
                prompt: 'Oh no, this code has a bug! What is wrong?',
                code: 'for i in range(3)\n    print(i)',
                options: [
                    'The for line is missing its colon',
                    'print cannot be used inside a loop',
                    'range needs a bigger number',
                    'Nothing, it works fine'
                ],
                answer: 0,
                explain: 'A for line opens a block, so it ends with a colon: for i in range(3):'
            },
            {
                type: 'type',
                prompt: 'How many times does this loop run? Type the number.',
                code: 'for i in range(10):\n    print("loop")',
                answers: ['10'],
                placeholder: 'Type a number…',
                explain: 'range(10) gives ten numbers, so the body runs ten times.'
            },
            {
                type: 'choice',
                prompt: 'What does this code show?',
                code: 'for i in range(2):\n    print("inside")\nprint("after")',
                options: ['inside, inside, after', 'after only', 'inside, after', 'Error'],
                answer: 0,
                explain: 'The indented print is inside the loop and runs twice. The unindented print runs once, after the loop.'
            },
            {
                type: 'choice',
                prompt: 'Which kind of loop repeats while a condition stays True?',
                options: ['while', 'for', 'if', 'elif'],
                answer: 0,
                explain: 'while checks its condition again on every pass, and stops the first time it is False.'
            },
            {
                type: 'type',
                prompt: 'Your turn! Type the call that gives a for loop the numbers 0, 1 and 2.',
                answers: ['range(3)'],
                isCode: true,
                placeholder: 'Type your code…',
                explain: 'range(3) hands out 0, 1 and 2: for i in range(3): is a loop that runs three times.'
            }
        ]
    },

    /* ---------------- UNIT 2 · PRACTICE ---------------- */
    'practice-u2': {
        title: 'Control Flow Workout',
        icon: 'zap',
        blurb: 'Ten mixed questions on if, elif, else and loops. No new ideas, just reps.',
        xp: 20,

        intro: [
            {
                icon: 'zap',
                title: 'Practice time',
                text: [
                    'This is a workout, not a new lesson. Everything here comes from Unit 2: comparisons, branches and loops.',
                    'A wrong answer costs a heart and comes back at the end, so read each question twice.'
                ]
            }
        ],

        questions: [
            {
                type: 'choice',
                prompt: 'What does this code show?',
                code: 'x = 12\nif x > 20:\n    print("big")\nelse:\n    print("small")',
                options: ['small', 'big', '12', 'Error'],
                answer: 0,
                explain: '12 is not bigger than 20, so the else block runs and prints small.'
            },
            {
                type: 'type',
                prompt: 'What does this code show? Type it exactly.',
                code: 'score = 100\nif score >= 100:\n    print("Perfect")',
                answers: ['Perfect'],
                placeholder: 'Type the output…',
                explain: '>= includes the number itself, so 100 is at least 100 and the block runs.'
            },
            {
                type: 'choice',
                prompt: 'What does this code show?',
                code: 'color = "blue"\nif color == "red":\n    print("Stop")\nelif color == "blue":\n    print("Go")\nelse:\n    print("Wait")',
                options: ['Go', 'Stop', 'Wait', 'Nothing at all'],
                answer: 0,
                explain: 'The first question is False, the second is True, so Go is printed and the rest is skipped.'
            },
            {
                type: 'type',
                prompt: 'How many times does this loop print x? Type the number.',
                code: 'for i in range(6):\n    print("x")',
                answers: ['6'],
                placeholder: 'Type a number…',
                explain: 'range(6) gives six numbers, so the loop body runs six times.'
            },
            {
                type: 'choice',
                prompt: 'What is i the first time round this loop?',
                code: 'for i in range(3):\n    print(i)',
                options: ['0', '1', '3', 'Nothing'],
                answer: 0,
                explain: 'Loops start at the first number range() gives, which is always 0.'
            },
            {
                type: 'choice',
                prompt: 'Oh no, this code has a bug! What is wrong?',
                code: 'if 4 > 2\n    print("yes")',
                options: [
                    'The if line is missing its colon',
                    'print should have a capital P',
                    '4 > 2 is not a question Python can answer',
                    'Nothing, it works fine'
                ],
                answer: 0,
                explain: 'An if line always ends with a colon before its indented block: if 4 > 2:'
            },
            {
                type: 'type',
                prompt: 'What does this code show? Type it exactly.',
                code: 'lives = 0\nif lives > 0:\n    print("Playing")\nelse:\n    print("Game over")',
                answers: ['Game over'],
                placeholder: 'Type the output…',
                explain: '0 is not bigger than 0, so the else block runs and prints Game over.'
            },
            {
                type: 'choice',
                prompt: 'What does this loop print?',
                code: 'count = 0\nwhile count < 3:\n    print(count)\n    count = count + 1',
                options: ['0, 1, 2', '1, 2, 3', '0, 1, 2, 3', 'It never stops'],
                answer: 0,
                explain: 'count starts at 0 and grows by one each pass. Once it reaches 3 the condition is False, so 0, 1 and 2 are printed.'
            },
            {
                type: 'choice',
                prompt: 'Which keyword handles every remaining case?',
                options: ['else', 'elif', 'if', 'while'],
                answer: 0,
                explain: 'else takes no condition and runs when nothing above it matched. elif still asks a question.'
            },
            {
                type: 'type',
                prompt: 'Your turn! Type the keyword that asks a second question after an if.',
                answers: ['elif'],
                isCode: true,
                placeholder: 'Type the keyword…',
                explain: 'elif, short for else if, is checked only when everything above it was False.'
            }
        ]
    },

    /* ---------------- UNIT 2 · QUIZ (trophy node) ---------------- */
    'trophy-u2': {
        title: 'Unit 2 Quiz',
        icon: 'trophy',
        blurb: 'The Unit 2 boss: 12 questions on comparisons, branches and loops. Score 80% to pass.',
        pass: 80,
        xp: 40,
        doneTitle: 'Unit 2 complete!',

        intro: [
            {
                icon: 'trophy',
                title: 'Unit 2 Quiz',
                text: [
                    'Twelve questions from all three Unit 2 lessons: comparisons, if with else and elif, and loops.',
                    'Score 80% or more to pass. A wrong answer costs a heart and comes back at the end.'
                ]
            }
        ],

        questions: [
            {
                type: 'choice',
                prompt: 'What does this code show?',
                code: 'print(3 >= 8)',
                options: ['False', 'True', '3 >= 8', 'Error'],
                answer: 0,
                explain: '3 is not at least 8, so the comparison is False.'
            },
            {
                type: 'type',
                prompt: 'What does this code show? Type it exactly.',
                code: 'print(7 != 7)',
                answers: ['False'],
                placeholder: 'Type the output…',
                explain: '!= asks whether two values are different. 7 and 7 are the same, so the answer is False.'
            },
            {
                type: 'choice',
                prompt: 'What does this code show?',
                code: 'points = 40\nif points >= 50:\n    print("Pass")\nelse:\n    print("Try again")',
                options: ['Try again', 'Pass', 'Nothing at all', 'Error'],
                answer: 0,
                explain: '40 is below 50, so the if block is skipped and the else block runs.'
            },
            {
                type: 'type',
                prompt: 'What does this code show? Type it exactly.',
                code: 'name = "Ada"\nif name == "Ada":\n    print("Hello Ada")',
                answers: ['Hello Ada'],
                placeholder: 'Type the output…',
                explain: 'The two strings match, so the comparison is True and the indented print runs.'
            },
            {
                type: 'choice',
                prompt: 'What does this code show?',
                code: 'score = 55\nif score >= 90:\n    print("Gold")\nelif score >= 50:\n    print("Silver")\nelse:\n    print("Bronze")',
                options: ['Silver', 'Gold', 'Bronze', 'Gold then Silver'],
                answer: 0,
                explain: '55 fails the first question but passes the second, so Silver is printed and Bronze is skipped.'
            },
            {
                type: 'choice',
                prompt: 'What does this code show?',
                code: 'age = 12\nif age >= 18:\n    print("Adult")\nelif age >= 13:\n    print("Teen")\nelse:\n    print("Kid")',
                options: ['Kid', 'Teen', 'Adult', 'Error'],
                answer: 0,
                explain: '12 is below both 18 and 13, so the chain falls through to else and prints Kid.'
            },
            {
                type: 'choice',
                prompt: 'Oh no, this code has a bug! What is wrong?',
                code: 'if 6 > 3:\nprint("Yes")\nelse:\n    print("No")',
                options: [
                    'The print under the if is not indented',
                    'else cannot follow an if',
                    '6 > 3 is False',
                    'Nothing, it works fine'
                ],
                answer: 0,
                explain: 'The block under an if must be indented, otherwise Python sees an empty block and raises an error.'
            },
            {
                type: 'type',
                prompt: 'How many times does this loop print Hi? Type the number.',
                code: 'for i in range(4):\n    print("Hi")',
                answers: ['4'],
                placeholder: 'Type a number…',
                explain: 'range(4) gives 0, 1, 2 and 3, so the body runs four times.'
            },
            {
                type: 'choice',
                prompt: 'What does this code show?',
                code: 'for i in range(2):\n    print("Go")\nprint("Done")',
                options: ['Go, Go, Done', 'Go, Done', 'Done', 'Go, Go'],
                answer: 0,
                explain: 'The indented print runs twice, then the unindented print runs once after the loop.'
            },
            {
                type: 'choice',
                prompt: 'What does this while loop print?',
                code: 'n = 2\nwhile n > 0:\n    print(n)\n    n = n - 1',
                options: ['2 then 1', '1 then 2', '2, 1, 0', 'Nothing at all'],
                answer: 0,
                explain: '2 is printed and n drops to 1, then 1 is printed and n drops to 0, which ends the loop.'
            },
            {
                type: 'type',
                prompt: 'What is the last number this loop prints?',
                code: 'for i in range(5):\n    print(i)',
                answers: ['4'],
                placeholder: 'Type a number…',
                explain: 'range(5) stops before 5, so the final value of i is 4.'
            },
            {
                type: 'choice',
                prompt: 'Which line starts a loop that repeats exactly seven times?',
                options: ['for i in range(7):', 'for i in range(1, 7):', 'while 7:', 'for 7 in range(i):'],
                answer: 0,
                explain: 'range(7) hands out seven numbers. range(1, 7) would give six, and while 7 never stops.'
            }
        ]
    }
});
