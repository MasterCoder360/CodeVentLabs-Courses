/* ============================================================
   CodeVent Labs — Python course content, Unit 5
   Text and dictionaries: measuring and slicing strings, changing
   them with methods and f-strings, and storing data by key.

   Same lesson shape as lessons.js: intro cards then questions,
   with choice and type answers. Loaded after lessons.js, it merges
   into the LESSONS map the player reads.
   ============================================================ */

Object.assign(LESSONS, {
    /* ---------------- UNIT 5 · LESSON 1 ---------------- */
    'l5-1': {
        title: 'A Slice of Text',
        icon: 'message-circle',
        blurb: 'Count, index and slice strings — and learn why they never change.',

        intro: [
            {
                icon: 'ruler',
                title: 'A string is a row of letters',
                text: [
                    'A string is a sequence of characters, so everything you learned about list positions works on it too.',
                    'len() counts its characters. Spaces and punctuation count as characters as well.'
                ],
                code: 'word = "python"\nprint(len(word))',
                output: '6'
            },
            {
                icon: 'eye',
                title: 'Picking letters by index',
                text: [
                    'Square brackets pick one character, starting at index 0. Negative indexes count from the end, just like a list.',
                    'Asking for an index past the end raises an IndexError.'
                ],
                code: 'word = "python"\nprint(word[0])\nprint(word[-1])',
                output: 'p\nn'
            },
            {
                icon: 'package',
                title: 'Slicing: a piece of the text',
                text: [
                    'A slice takes a range: text[start:end]. The start is included, the end is not.',
                    'Leave the start out to begin at the first character, or leave the end out to run to the last one.'
                ],
                code: 'word = "python"\nprint(word[0:3])\nprint(word[3:])\nprint(word[:2])',
                output: 'pyt\nhon\npy'
            },
            {
                icon: 'zap',
                title: 'A third number: the step',
                text: [
                    'A second colon adds a step. word[::2] takes every second character, and a step of -1 reverses the whole string.',
                    'This is a quick way to check for palindromes.'
                ],
                code: 'word = "python"\nprint(word[::2])\nprint(word[::-1])',
                output: 'pto\nnohtyp'
            },
            {
                icon: 'lock',
                title: 'Strings cannot be edited',
                text: [
                    'Strings are immutable, which means they can never change in place. word[0] = "P" is an error.',
                    'Instead you build a new string from the old one, usually with a method.'
                ],
                code: 'word = "python"\nword[0] = "P"',
                output: "TypeError: 'str' object does not support item assignment"
            }
        ],

        questions: [
            {
                type: 'type',
                prompt: 'What number does this print?',
                code: 'name = "Ada"\nprint(len(name))',
                answers: ['3'],
                placeholder: 'Type a number…',
                explain: 'A, d and a are three characters, so len() returns 3.'
            },
            {
                type: 'type',
                prompt: 'What does this code show? Type it exactly.',
                code: 'word = "code"\nprint(word[0])',
                answers: ['c'],
                placeholder: 'Type the output…',
                explain: 'Index 0 is the first character: c.'
            },
            {
                type: 'choice',
                prompt: 'What does this code show?',
                code: 'word = "code"\nprint(word[-1])',
                options: ['e', 'c', 'd', 'Error'],
                answer: 0,
                explain: '-1 points at the last character, which is e.'
            },
            {
                type: 'choice',
                prompt: 'What does this code show?',
                code: 'word = "coding"\nprint(word[0:3])',
                options: ['cod', 'codi', 'odi', 'coding'],
                answer: 0,
                explain: 'The slice starts at 0 and stops before 3, so it takes indexes 0, 1 and 2: cod.'
            },
            {
                type: 'type',
                prompt: 'What does this code show? Type it exactly.',
                code: 'word = "coding"\nprint(word[3:])',
                answers: ['ing'],
                placeholder: 'Type the output…',
                explain: 'With no end given, the slice runs from index 3 to the last character: ing.'
            },
            {
                type: 'choice',
                prompt: 'What does this code show?',
                code: 'word = "abc"\nprint(word[::-1])',
                options: ['cba', 'abc', 'ac', 'Error'],
                answer: 0,
                explain: 'A step of -1 walks the string backwards, so abc comes out as cba.'
            },
            {
                type: 'choice',
                prompt: 'Oh no, this code has a bug! What is wrong?',
                code: 'name = "sam"\nname[0] = "S"',
                options: [
                    'Strings cannot be changed in place — you must build a new one',
                    'Index 0 does not exist',
                    'The letter S must be lowercase',
                    'Nothing, it renames sam to Sam'
                ],
                answer: 0,
                explain: 'Strings are immutable. Use a method such as name.capitalize() and store the result in a new variable.'
            },
            {
                type: 'type',
                prompt: 'What does this code show? Type it exactly.',
                code: 'word = "hello"\nprint(word[1:4])',
                answers: ['ell'],
                placeholder: 'Type the output…',
                explain: 'Indexes 1, 2 and 3 are taken; index 4 is where the slice stops: ell.'
            },
            {
                type: 'choice',
                prompt: 'What is the index of the last character of a string called s?',
                options: ['len(s) - 1', 'len(s)', 'len(s) + 1', '0'],
                answer: 0,
                explain: 'Counting starts at 0, so a string of length 5 ends at index 4: len(s) - 1. The shortcut s[-1] does the same job.'
            }
        ]
    },

    /* ---------------- UNIT 5 · LESSON 2 ---------------- */
    'l5-2': {
        title: 'Text in Shape',
        icon: 'sparkles',
        blurb: 'Clean up and reshape text with methods, then drop values straight into f-strings.',

        intro: [
            {
                icon: 'refresh-cw',
                title: 'Methods belong to the value',
                text: [
                    'A method is a command that belongs to a value. You call it with a dot: text.upper().',
                    'Methods never change the original string — they hand back a new one, so store it if you want to keep it.'
                ],
                code: 'name = "ada"\nprint(name.upper())\nprint(name)',
                output: 'ADA\nada'
            },
            {
                icon: 'sparkles',
                title: 'A small toolkit',
                text: [
                    '.upper() and .lower() change case. .strip() trims spaces from both ends. .replace(a, b) swaps one piece of text for another.',
                    '.split(",") cuts a string into a list, and .capitalize() upper-cases the first letter.'
                ],
                code: 'text = "  hi  "\nprint(text.strip())\nprint("a-b".split("-"))',
                output: 'hi\n["a", "b"]'
            },
            {
                icon: 'zap',
                title: 'f-strings: text with holes',
                text: [
                    'An f-string starts with f before the quote. Anything inside curly braces is worked out and dropped into the text.',
                    'This replaces the awkward habit of gluing strings and numbers together with +.'
                ],
                code: 'name = "Ada"\nscore = 9\nprint(f"{name} scored {score}")',
                output: 'Ada scored 9'
            },
            {
                icon: 'calculator',
                title: 'Working inside the braces',
                text: [
                    'The braces can hold any expression, not just a name: maths, method calls, even a slice.',
                    'Python works it out first, then turns the result into text for you.'
                ],
                code: 'price = 4\nprint(f"Two cost {price * 2}")\nprint("Upper:", "ok".upper())',
                output: 'Two cost 8\nUpper: OK'
            },
            {
                icon: 'shield-check',
                title: 'Checking what is inside',
                text: [
                    'The keyword in asks whether a piece of text appears inside another. It gives True or False.',
                    'This is how you test for a word, a letter or a prefix without writing a loop.'
                ],
                code: 'msg = "hello world"\nprint("world" in msg)\nprint("bye" in msg)',
                output: 'True\nFalse'
            }
        ],

        questions: [
            {
                type: 'type',
                prompt: 'What does this code show? Type it exactly.',
                code: 'word = "code"\nprint(word.upper())',
                answers: ['CODE'],
                placeholder: 'Type the output…',
                explain: '.upper() returns a copy with every letter in capitals: CODE.'
            },
            {
                type: 'choice',
                prompt: 'What does this code show?',
                code: 'word = "Code"\nprint(word.lower())',
                options: ['code', 'Code', 'CODE', 'Error'],
                answer: 0,
                explain: '.lower() returns the whole string in lowercase: code.'
            },
            {
                type: 'choice',
                prompt: 'What does this code show?',
                code: 'text = "  hi  "\nprint(text.strip())',
                options: ['hi', '  hi  ', 'hi  ', 'Error'],
                answer: 0,
                explain: '.strip() removes spaces from both ends, leaving just hi.'
            },
            {
                type: 'type',
                prompt: 'What does this code show? Type it exactly.',
                code: 'print("cat".replace("c", "b"))',
                answers: ['bat'],
                placeholder: 'Type the output…',
                explain: '.replace("c", "b") swaps every c for a b, so cat becomes bat.'
            },
            {
                type: 'choice',
                prompt: 'What does this code show?',
                code: 'name = "Ada"\nscore = 10\nprint(f"{name}: {score}")',
                options: ['Ada: 10', 'name: score', '{Ada}: {10}', 'Error'],
                answer: 0,
                explain: 'The braces are filled with the values of name and score, so the result is Ada: 10.'
            },
            {
                type: 'type',
                prompt: 'What does this code show? Type it exactly.',
                code: 'n = 3\nprint(f"Total {n * 2}")',
                answers: ['Total 6'],
                placeholder: 'Type the output…',
                explain: 'The braces hold an expression, so 3 * 2 is worked out and dropped in as 6.'
            },
            {
                type: 'choice',
                prompt: 'What does this code show?',
                code: 'print("sun" in "sunny")',
                options: ['True', 'False', 'sunny', 'Error'],
                answer: 0,
                explain: 'The letters sun do appear inside sunny, so in gives True.'
            },
            {
                type: 'choice',
                prompt: 'Oh no, this code has a bug! What is wrong?',
                code: 'name = "Ada"\nprint("Hi, " + name + "! You have " + 3 + " gems")',
                options: [
                    'The number 3 cannot be joined to text with +',
                    'name cannot be used twice',
                    'The exclamation mark ends the string too early',
                    'Nothing, it works fine'
                ],
                answer: 0,
                explain: 'Text and numbers cannot be joined with +. Use an f-string, or wrap 3 in str().'
            },
            {
                type: 'choice',
                prompt: 'What does this code show?',
                code: 'print("a,b,c".split(","))',
                options: ['["a", "b", "c"]', '"abc"', 'a,b,c', '["a,b,c"]'],
                answer: 0,
                explain: '.split(",") cuts the text at every comma and returns a list of the pieces.'
            },
            {
                type: 'type',
                prompt: 'Your turn! Type the code that prints Hi followed by the value of name using an f-string.',
                answers: ['print(f"Hi {name}")', "print(f'Hi {name}')"],
                isCode: true,
                placeholder: 'Type your code…',
                explain: 'The f turns the string into a template, and {name} is replaced by the value when it prints.'
            }
        ]
    },

    /* ---------------- UNIT 5 · LESSON 3 ---------------- */
    'l5-3': {
        title: 'Keys and Values',
        icon: 'shapes',
        blurb: 'Look data up by name with dictionaries, instead of counting positions.',

        intro: [
            {
                icon: 'shapes',
                title: 'A labelled list',
                text: [
                    'A list finds values by position. A dictionary finds them by key, which can be a name.',
                    'Write a dictionary with curly braces: each key, a colon, then its value. Pairs are separated by commas.'
                ],
                code: 'scores = {"Ada": 10, "Sam": 7}\nprint(scores["Ada"])',
                output: '10'
            },
            {
                icon: 'circle-alert',
                title: 'A missing key stops the program',
                text: [
                    'Asking for a key that is not there raises a KeyError — it does not quietly give you nothing.',
                    'Use .get(key, default) when a key might be missing: it hands back your default instead of crashing.'
                ],
                code: 'scores = {"Ada": 10}\nprint(scores.get("Ada"))\nprint(scores.get("Zoe", 0))',
                output: '10\n0'
            },
            {
                icon: 'pencil',
                title: 'Adding and updating',
                text: [
                    'Square brackets with a key both read and write. If the key exists its value is replaced; if not, the pair is added.',
                    'This is how you count things: start with 0 under a key, then add one each time.'
                ],
                code: 'scores = {"Ada": 10}\nscores["Sam"] = 7\nscores["Ada"] = 11\nprint(scores)',
                output: "{'Ada': 11, 'Sam': 7}"
            },
            {
                icon: 'eye',
                title: 'Looking before you leap',
                text: [
                    'The keyword in checks whether a key exists, and len() counts the pairs.',
                    'Pairs are not in a fixed order, so never rely on the order they are printed in.'
                ],
                code: 'scores = {"Ada": 10}\nprint("Ada" in scores)\nprint(len(scores))',
                output: 'True\n1'
            },
            {
                icon: 'refresh-cw',
                title: 'Walking a dictionary',
                text: [
                    'for key in scores gives each key. scores.items() gives each key and value together, one pair per pass.',
                    'You can unpack a pair straight into two names: for name, points in scores.items():'
                ],
                code: 'scores = {"Ada": 10}\nfor name, points in scores.items():\n    print(name, points)',
                output: 'Ada 10'
            }
        ],

        questions: [
            {
                type: 'type',
                prompt: 'What does this code show? Type it exactly.',
                code: 'ages = {"Ada": 12, "Sam": 9}\nprint(ages["Sam"])',
                answers: ['9'],
                placeholder: 'Type the output…',
                explain: 'The key "Sam" holds 9, so that is what the lookup returns.'
            },
            {
                type: 'choice',
                prompt: 'What does this code show?',
                code: 'pets = {"cat": 2}\nprint(pets.get("dog", 0))',
                options: ['0', '2', 'None', 'KeyError'],
                answer: 0,
                explain: 'There is no dog key, so .get() returns the default you gave it: 0.'
            },
            {
                type: 'choice',
                prompt: 'What does this code show?',
                code: 'pets = {"cat": 2}\npets["dog"] = 1\nprint(len(pets))',
                options: ['2', '1', '3', 'Error'],
                answer: 0,
                explain: 'Writing to a new key adds a pair, so the dictionary now holds two pairs.'
            },
            {
                type: 'type',
                prompt: 'What does this code show? Type it exactly.',
                code: 'scores = {"Ada": 10}\nscores["Ada"] = 12\nprint(scores["Ada"])',
                answers: ['12'],
                placeholder: 'Type the output…',
                explain: 'The key already exists, so its value is replaced with 12.'
            },
            {
                type: 'choice',
                prompt: 'What does this code show?',
                code: 'data = {"a": 1}\nprint("b" in data)',
                options: ['False', 'True', 'None', 'KeyError'],
                answer: 0,
                explain: 'in asks whether the key exists. There is no b, so the answer is False and nothing crashes.'
            },
            {
                type: 'choice',
                prompt: 'Oh no, this code crashes! Why?',
                code: 'data = {"a": 1}\nprint(data["b"])',
                options: [
                    'There is no key "b", so Python raises a KeyError',
                    'Dictionary values must be text',
                    'Square brackets cannot read a dictionary',
                    'Nothing, it prints 1'
                ],
                answer: 0,
                explain: 'A direct lookup with a missing key raises KeyError. Use .get("b", 0) when the key might be absent.'
            },
            {
                type: 'choice',
                prompt: 'What does this code show?',
                code: 'counts = {}\nfor letter in ["a", "b", "a"]:\n    counts[letter] = counts.get(letter, 0) + 1\nprint(counts["a"])',
                options: ['2', '1', '3', 'Error'],
                answer: 0,
                explain: 'Each a adds one to its count. It is seen twice, so the final count is 2.'
            },
            {
                type: 'type',
                prompt: 'What number does this print?',
                code: 'data = {"x": 1, "y": 2, "z": 3}\nprint(len(data))',
                answers: ['3'],
                placeholder: 'Type a number…',
                explain: 'len() counts the pairs, and there are three of them.'
            },
            {
                type: 'choice',
                prompt: 'What does this loop print?',
                code: 'data = {"a": 1}\nfor key, value in data.items():\n    print(key, value)',
                options: ['a 1', 'a', '1', '("a", 1)'],
                answer: 0,
                explain: '.items() hands each pair to the two names, so the loop prints the key then its value.'
            },
            {
                type: 'type',
                prompt: 'Your turn! Type the code that stores 5 under the key "apples" in a dictionary called basket.',
                answers: ['basket["apples"] = 5', "basket['apples'] = 5"],
                isCode: true,
                placeholder: 'Type your code…',
                explain: 'Square brackets with the key on the left of the equals sign create the pair.'
            }
        ]
    },

    /* ---------------- UNIT 5 · PRACTICE ---------------- */
    'practice-u5': {
        title: 'Text & Tables Workout',
        icon: 'zap',
        blurb: 'Ten mixed questions on slicing, string methods, f-strings and dictionaries.',
        xp: 20,

        intro: [
            {
                icon: 'zap',
                title: 'Practice time',
                text: [
                    'Everything here comes from Unit 5: text indexes and slices, methods, f-strings and dictionary lookups.',
                    'A wrong answer costs a heart and comes back at the end, so read each question twice.'
                ]
            }
        ],

        questions: [
            {
                type: 'type',
                prompt: 'What number does this print?',
                code: 'print(len("robot"))',
                answers: ['5'],
                placeholder: 'Type a number…',
                explain: 'r, o, b, o and t are five characters.'
            },
            {
                type: 'choice',
                prompt: 'What does this code show?',
                code: 'word = "python"\nprint(word[0:2])',
                options: ['py', 'pyt', 'yth', 'python'],
                answer: 0,
                explain: 'The slice takes indexes 0 and 1, and stops before 2: py.'
            },
            {
                type: 'type',
                prompt: 'What does this code show? Type it exactly.',
                code: 'print("Go".lower())',
                answers: ['go'],
                placeholder: 'Type the output…',
                explain: '.lower() returns a lowercase copy: go.'
            },
            {
                type: 'choice',
                prompt: 'What does this code show?',
                code: 'n = 4\nprint(f"{n} + 1 = {n + 1}")',
                options: ['4 + 1 = 5', 'n + 1 = n + 1', '4 + 1 = 41', 'Error'],
                answer: 0,
                explain: 'Both braces are filled in: the name with 4, and the sum with 5.'
            },
            {
                type: 'choice',
                prompt: 'What does this code show?',
                code: 'print("  ok ".strip())',
                options: ['ok', ' ok', '  ok ', 'ok '],
                answer: 0,
                explain: '.strip() trims spaces from both ends at once, leaving ok.'
            },
            {
                type: 'type',
                prompt: 'What does this code show? Type it exactly.',
                code: 'ages = {"Ada": 12}\nprint(ages.get("Sam", 0))',
                answers: ['0'],
                placeholder: 'Type the output…',
                explain: 'There is no Sam key, so the default 0 comes back.'
            },
            {
                type: 'choice',
                prompt: 'What does this code show?',
                code: 'data = {"a": 1}\ndata["b"] = 2\nprint(len(data))',
                options: ['2', '1', '3', 'Error'],
                answer: 0,
                explain: 'A new key adds a pair, so the dictionary holds two pairs.'
            },
            {
                type: 'choice',
                prompt: 'Oh no, this code has a bug! What is wrong?',
                code: 'print("Score: " + 5)',
                options: [
                    'Text and a number cannot be joined with +',
                    'Score should not have a colon',
                    'print only shows text',
                    'Nothing, it prints Score: 5'
                ],
                answer: 0,
                explain: 'The plus sign cannot join a string to a number. Use f"Score: {5}" or str(5).'
            },
            {
                type: 'choice',
                prompt: 'What does this code show?',
                code: 'print("abc"[::-1])',
                options: ['cba', 'abc', 'a', 'Error'],
                answer: 0,
                explain: 'A step of -1 reverses the string, so abc becomes cba.'
            },
            {
                type: 'type',
                prompt: 'Your turn! Type the code that prints the uppercase value of word.',
                answers: ['print(word.upper())'],
                isCode: true,
                placeholder: 'Type your code…',
                explain: 'The method sits after the value: word.upper(), and print() shows the result.'
            }
        ]
    },

    /* ---------------- UNIT 5 · QUIZ ---------------- */
    'trophy-u5': {
        title: 'Unit 5 Quiz',
        icon: 'trophy',
        blurb: 'The Unit 5 boss: 12 questions on text, methods, f-strings and dictionaries. Score 80% to pass.',
        pass: 80,
        xp: 40,
        doneTitle: 'Unit 5 complete!',

        intro: [
            {
                icon: 'trophy',
                title: 'Unit 5 Quiz',
                text: [
                    'Twelve questions from all three lessons: slicing text, reshaping it with methods and f-strings, and looking data up by key.',
                    'Score 80% or more to pass. A wrong answer costs a heart and comes back at the end.'
                ]
            }
        ],

        questions: [
            {
                type: 'type',
                prompt: 'What number does this print?',
                code: 'print(len("hi there"))',
                answers: ['8'],
                placeholder: 'Type a number…',
                explain: 'The space counts as a character: h, i, space, t, h, e, r, e — eight in all.'
            },
            {
                type: 'type',
                prompt: 'What does this code show? Type it exactly.',
                code: 'print("robot"[0])',
                answers: ['r'],
                placeholder: 'Type the output…',
                explain: 'Index 0 is the first character, r.'
            },
            {
                type: 'choice',
                prompt: 'What does this code show?',
                code: 'print("robot"[-1])',
                options: ['t', 'r', 'o', 'Error'],
                answer: 0,
                explain: '-1 is the last character of the string: t.'
            },
            {
                type: 'choice',
                prompt: 'What does this code show?',
                code: 'print("machine"[0:3])',
                options: ['mac', 'mach', 'ach', 'machine'],
                answer: 0,
                explain: 'Indexes 0, 1 and 2 are taken: mac.'
            },
            {
                type: 'type',
                prompt: 'What does this code show? Type it exactly.',
                code: 'print("Hello".upper())',
                answers: ['HELLO'],
                placeholder: 'Type the output…',
                explain: '.upper() makes every letter a capital, so HELLO.'
            },
            {
                type: 'choice',
                prompt: 'What does this code show?',
                code: 'print("  yes  ".strip())',
                options: ['yes', '  yes  ', 'yes  ', 'Error'],
                answer: 0,
                explain: '.strip() removes the spaces at both ends.'
            },
            {
                type: 'choice',
                prompt: 'What does this code show?',
                code: 'name = "Ada"\nscore = 5\nprint(f"{name} has {score}")',
                options: ['Ada has 5', 'name has score', 'Ada has {score}', 'Error'],
                answer: 0,
                explain: 'Both braces are replaced by the values they name.'
            },
            {
                type: 'type',
                prompt: 'What does this code show? Type it exactly.',
                code: 'n = 2\nprint(f"Half of {n * 4} is 4")',
                answers: ['Half of 8 is 4'],
                placeholder: 'Type the output…',
                explain: 'The braces work out 2 * 4 as 8, and the rest of the text stays as it is.'
            },
            {
                type: 'choice',
                prompt: 'What does this code show?',
                code: 'ages = {"Ada": 12, "Sam": 9}\nprint(ages["Ada"])',
                options: ['12', '9', 'Ada', 'Error'],
                answer: 0,
                explain: 'Looking up the key Ada returns the value stored under it: 12.'
            },
            {
                type: 'choice',
                prompt: 'What does this code show?',
                code: 'ages = {"Ada": 12}\nprint(ages.get("Zoe", 0))',
                options: ['0', '12', 'None', 'KeyError'],
                answer: 0,
                explain: 'Zoe is not a key, so .get() returns the default 0 instead of crashing.'
            },
            {
                type: 'choice',
                prompt: 'Oh no, this code has a bug! What is wrong?',
                code: 'data = {"a": 1}\nprint(data["b"])',
                options: [
                    'The key "b" does not exist, so this raises a KeyError',
                    'Dictionaries cannot be printed',
                    'Keys must be numbers',
                    'Nothing, it prints None'
                ],
                answer: 0,
                explain: 'A missing key in a direct lookup raises KeyError. Use .get("b") or check with in first.'
            },
            {
                type: 'choice',
                prompt: 'What does this loop print?',
                code: 'data = {"a": 1, "b": 2}\nfor key, value in data.items():\n    print(key, value)',
                options: ['Each key with its value', 'Only the keys', 'Only the values', 'Nothing'],
                answer: 0,
                explain: '.items() gives a key and its value together, so each pair is printed on its own line.'
            }
        ]
    }
});
