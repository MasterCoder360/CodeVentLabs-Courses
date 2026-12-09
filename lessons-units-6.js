/* ============================================================
   CodeVent Labs — Python course content, Unit 6
   Real programs: catching errors instead of crashing, borrowing
   power from modules, and defining your own types with classes.

   Same lesson shape as lessons.js: intro cards then questions,
   with choice and type answers. Loaded after lessons.js, it merges
   into the LESSONS map the player reads.
   ============================================================ */

Object.assign(LESSONS, {
    /* ---------------- UNIT 6 · LESSON 1 ---------------- */
    'l6-1': {
        title: 'Catch the Errors',
        icon: 'shield-check',
        blurb: 'Stop a crash with try and except, and handle the error instead.',

        intro: [
            {
                icon: 'circle-alert',
                title: 'Errors are messages, not monsters',
                text: [
                    'Every error has a type and a message. The type says what kind of problem it is, and the message points at the line.',
                    'Reading the last line of the error is the fastest way to find a bug.'
                ],
                code: 'print(int("hello"))',
                output: "ValueError: invalid literal for int() with base 10: 'hello'"
            },
            {
                icon: 'shield-check',
                title: 'try and except',
                text: [
                    'Code inside try runs normally. If it raises an error, Python jumps straight to except instead of stopping the program.',
                    'If nothing goes wrong, the except block is skipped completely.'
                ],
                code: 'try:\n    n = int("hello")\nexcept ValueError:\n    print("That is not a number")',
                output: 'That is not a number'
            },
            {
                icon: 'eye',
                title: 'Name the error you expect',
                text: [
                    'You can catch a specific error, like ValueError or ZeroDivisionError. Catching the right one keeps the rest of your bugs visible.',
                    'A bare except catches everything, which hides real mistakes. Name the error whenever you can.'
                ],
                code: 'try:\n    print(10 / 0)\nexcept ZeroDivisionError:\n    print("Cannot divide by zero")',
                output: 'Cannot divide by zero'
            },
            {
                icon: 'check',
                title: 'A safe number reader',
                text: [
                    'The classic use: ask for a number, and keep asking until the text really is one.',
                    'This is exactly how a game stops a player typing letters into a score box.'
                ],
                code: 'text = "42"\ntry:\n    score = int(text)\n    print(score + 1)\nexcept ValueError:\n    print("Please type a number")',
                output: '43'
            }
        ],

        questions: [
            {
                type: 'choice',
                prompt: 'What does this code show?',
                code: 'try:\n    print(int("abc"))\nexcept ValueError:\n    print("bad input")',
                options: ['bad input', 'abc', '0', 'Error'],
                answer: 0,
                explain: 'int("abc") raises a ValueError, so Python skips to except and prints bad input.'
            },
            {
                type: 'choice',
                prompt: 'What does this code show?',
                code: 'try:\n    print(int("7"))\nexcept ValueError:\n    print("bad input")',
                options: ['7', 'bad input', '7 then bad input', 'Error'],
                answer: 0,
                explain: '"7" converts cleanly, so nothing goes wrong and the except block never runs.'
            },
            {
                type: 'type',
                prompt: 'What does this code show? Type it exactly.',
                code: 'try:\n    print(5 / 0)\nexcept ZeroDivisionError:\n    print("zero")',
                answers: ['zero'],
                placeholder: 'Type the output…',
                explain: 'Dividing by zero raises ZeroDivisionError, so the except block prints zero.'
            },
            {
                type: 'choice',
                prompt: 'When does the except block run?',
                options: [
                    'Only when the try block raises the named error',
                    'Every time, straight after try',
                    'Only when the try block succeeds',
                    'Only when the program starts'
                ],
                answer: 0,
                explain: 'except is a safety net: it runs when an error is raised, and is skipped when the try block works.'
            },
            {
                type: 'choice',
                prompt: 'Which line would raise a ValueError?',
                options: ['int("ten")', 'int("10")', '10 / 2', 'print("ten")'],
                answer: 0,
                explain: 'int() needs text that looks like a whole number. "ten" cannot be converted, so it raises ValueError.'
            },
            {
                type: 'choice',
                prompt: 'Oh no, this code has a bug! What is wrong?',
                code: 'try:\n    print(int("x"))\ncatch ValueError:\n    print("no")',
                options: [
                    'Python uses except, not catch',
                    'ValueError should be in quotes',
                    'try must come after except',
                    'Nothing, it works fine'
                ],
                answer: 0,
                explain: 'The keyword is except. catch belongs to other languages such as JavaScript.'
            },
            {
                type: 'type',
                prompt: 'What does this code show? Type it exactly.',
                code: 'try:\n    total = 10 + 5\n    print(total)\nexcept ValueError:\n    print("no")',
                answers: ['15'],
                placeholder: 'Type the output…',
                explain: 'Adding two numbers cannot raise a ValueError, so the try block finishes and prints 15.'
            },
            {
                type: 'choice',
                prompt: 'Why is naming the error type better than a bare except?',
                options: [
                    'It leaves unexpected errors visible instead of hiding them',
                    'It makes the program run faster',
                    'A bare except is not allowed in Python',
                    'It stops the try block from running'
                ],
                answer: 0,
                explain: 'Catching only the error you expect means a different bug still stops the program and shows you what happened.'
            },
            {
                type: 'choice',
                prompt: 'What error does int("4.5") raise?',
                options: ['ValueError', 'ZeroDivisionError', 'KeyError', 'IndexError'],
                answer: 0,
                explain: '"4.5" is not a whole number, so int() cannot convert it and raises ValueError. float("4.5") would work.'
            }
        ]
    },

    /* ---------------- UNIT 6 · LESSON 2 ---------------- */
    'l6-2': {
        title: 'Power from Modules',
        icon: 'globe',
        blurb: 'Import ready-made tools instead of writing everything yourself.',

        intro: [
            {
                icon: 'globe',
                title: 'A toolbox you can borrow',
                text: [
                    'Python ships with hundreds of modules: files of code somebody already wrote and tested.',
                    'Import one and its functions become available in your program.'
                ],
                code: 'import math\nprint(math.sqrt(16))',
                output: '4.0'
            },
            {
                icon: 'ruler',
                title: 'The dot is the address',
                text: [
                    'After import math, everything in the module is reached through math. and a dot.',
                    'That is why you write math.sqrt() and not just sqrt(). It keeps names from different modules from clashing.'
                ],
                code: 'import math\nprint(math.floor(3.9))\nprint(math.pi)',
                output: '3\n3.141592653589793'
            },
            {
                icon: 'zap',
                title: 'Import just what you need',
                text: [
                    'from math import sqrt brings one name straight into your program, with no prefix.',
                    'This is shorter, but a big program can get confusing if too many names arrive this way.'
                ],
                code: 'from math import sqrt\nprint(sqrt(25))',
                output: '5.0'
            },
            {
                icon: 'sparkles',
                title: 'Random numbers',
                text: [
                    'The random module is how games roll dice. random.randint(1, 6) gives a whole number from 1 to 6, and both ends count.',
                    'random.choice() picks one value from a list, which is perfect for shuffling a quiz.'
                ],
                code: 'import random\nprint(random.randint(1, 6))\nprint(random.choice(["red", "blue"]))',
                output: '4\nblue'
            },
            {
                icon: 'package',
                title: 'Your own modules',
                text: [
                    'Any .py file is a module. A file called helpers.py holding a function greet() can be imported with import helpers.',
                    'That is how large programs stay organised: small files, each with one job.'
                ],
                code: 'import helpers\nhelpers.greet()'
            }
        ],

        questions: [
            {
                type: 'type',
                prompt: 'What does this code show? Type it exactly.',
                code: 'import math\nprint(math.sqrt(9))',
                answers: ['3.0'],
                placeholder: 'Type the output…',
                explain: 'sqrt() always returns a float, so the square root of 9 prints as 3.0.'
            },
            {
                type: 'choice',
                prompt: 'Which line correctly imports the math module?',
                options: ['import math', 'include math', 'using math', 'math import'],
                answer: 0,
                explain: 'Python uses import followed by the module name.'
            },
            {
                type: 'choice',
                prompt: 'What does this code show?',
                code: 'import math\nprint(math.floor(2.8))',
                options: ['2', '3', '2.8', 'Error'],
                answer: 0,
                explain: 'math.floor() rounds down to the nearest whole number, so 2.8 becomes 2.'
            },
            {
                type: 'type',
                prompt: 'After from math import sqrt, how do you call the square root of 36? Type the call only.',
                answers: ['sqrt(36)'],
                isCode: true,
                placeholder: 'Type your code…',
                explain: 'from ... import brings the name in directly, so no math. prefix is needed.'
            },
            {
                type: 'choice',
                prompt: 'What does random.randint(1, 6) return?',
                options: [
                    'A whole number from 1 to 6, including both ends',
                    'A decimal from 1 to 6',
                    'Only 1 or 6',
                    'Always 3'
                ],
                answer: 0,
                explain: 'randint includes both ends, so 1 and 6 can both come up — just like a die.'
            },
            {
                type: 'choice',
                prompt: 'Oh no, this code has a bug! What is wrong?',
                code: 'import math\nprint(sqrt(16))',
                options: [
                    'sqrt must be reached through the module: math.sqrt(16)',
                    'sqrt only works on text',
                    'math must be imported twice',
                    'Nothing, it prints 4.0'
                ],
                answer: 0,
                explain: 'A plain import keeps the names inside math, so you must write math.sqrt(16).'
            },
            {
                type: 'choice',
                prompt: 'What does this code show?',
                code: 'import random\nprint(random.choice(["a", "b", "c"]))',
                options: [
                    'One of the three letters, picked at random',
                    'The whole list',
                    'The number of items',
                    'An error, because the list is text'
                ],
                answer: 0,
                explain: 'choice() returns one value from the sequence, so you get a, b or c.'
            },
            {
                type: 'type',
                prompt: 'What number does this print?',
                code: 'import math\nprint(math.floor(7.9))',
                answers: ['7'],
                placeholder: 'Type the output…',
                explain: 'floor() always rounds down, and the nearest whole number below 7.9 is 7.'
            },
            {
                type: 'choice',
                prompt: 'Which file could you import as a module called helpers?',
                options: ['helpers.py', 'helpers.txt', 'helpers.html', 'helpers.csv'],
                answer: 0,
                explain: 'Python modules are .py files, so helpers.py is the one that can be imported.'
            }
        ]
    },

    /* ---------------- UNIT 6 · LESSON 3 ---------------- */
    'l6-3': {
        title: 'Build Your Own Type',
        icon: 'bot',
        blurb: 'Bundle data and actions together with a class, and make objects from it.',

        intro: [
            {
                icon: 'bot',
                title: 'A blueprint and its copies',
                text: [
                    'A class is a blueprint that describes data and the actions that go with it. An object is one real copy made from that blueprint.',
                    'Think of the class as a cookie cutter and the objects as the cookies.'
                ],
                code: 'class Dog:\n    def __init__(self, name):\n        self.name = name\n\nrex = Dog("Rex")\nprint(rex.name)',
                output: 'Rex'
            },
            {
                icon: 'pencil',
                title: '__init__ sets things up',
                text: [
                    '__init__ runs automatically the moment you create an object. It is where you store the starting values.',
                    'self is the object being built, so self.name = name saves the value on that particular dog.'
                ],
                code: 'class Cat:\n    def __init__(self, name, age):\n        self.name = name\n        self.age = age\n\nmomo = Cat("Momo", 3)\nprint(momo.age)',
                output: '3'
            },
            {
                icon: 'zap',
                title: 'Methods are actions',
                text: [
                    'A function written inside a class is called a method. It always takes self first, so it can reach the object\'s data.',
                    'Call it with a dot on the object: rex.bark().'
                ],
                code: 'class Dog:\n    def __init__(self, name):\n        self.name = name\n\n    def bark(self):\n        print(self.name + " says woof")\n\nrex = Dog("Rex")\nrex.bark()',
                output: 'Rex says woof'
            },
            {
                icon: 'package',
                title: 'Each object keeps its own data',
                text: [
                    'Every object has its own copy of the attributes. Changing one does not touch the other.',
                    'This is the whole point: one blueprint, many independent things.'
                ],
                code: 'class Dog:\n    def __init__(self, name):\n        self.name = name\n\nrex = Dog("Rex")\nsam = Dog("Sam")\nrex.name = "Max"\nprint(sam.name)',
                output: 'Sam'
            }
        ],

        questions: [
            {
                type: 'choice',
                prompt: 'What does this code show?',
                code: 'class Dog:\n    def __init__(self, name):\n        self.name = name\n\nrex = Dog("Rex")\nprint(rex.name)',
                options: ['Rex', 'name', 'Dog', 'Error'],
                answer: 0,
                explain: 'The name passed in is stored on the object, so rex.name is Rex.'
            },
            {
                type: 'choice',
                prompt: 'What is a class?',
                options: [
                    'A blueprint for making objects with their own data and actions',
                    'A list of numbers',
                    'A command that prints text',
                    'Another word for a variable'
                ],
                answer: 0,
                explain: 'A class describes what an object holds and can do. Each object is one copy made from it.'
            },
            {
                type: 'type',
                prompt: 'What does this code show? Type it exactly.',
                code: 'class Dog:\n    def __init__(self, name):\n        self.name = name\n\n    def bark(self):\n        print(self.name + "!")\n\nd = Dog("Rex")\nd.bark()',
                answers: ['Rex!'],
                placeholder: 'Type the output…',
                explain: 'bark() reaches the object\'s own name and prints it with an exclamation mark: Rex!'
            },
            {
                type: 'choice',
                prompt: 'When does __init__ run?',
                options: [
                    'Automatically, each time an object is created',
                    'Only when you call it by hand',
                    'Once at the end of the program',
                    'Never, unless it is printed'
                ],
                answer: 0,
                explain: 'Python calls __init__ as part of creating the object, so you never call it yourself.'
            },
            {
                type: 'choice',
                prompt: 'What does self mean inside a method?',
                options: [
                    'The object the method was called on',
                    'The name of the class',
                    'A variable that must be imported',
                    'The number of objects created'
                ],
                answer: 0,
                explain: 'self is the current object, which is how a method reads and changes that object\'s own data.'
            },
            {
                type: 'choice',
                prompt: 'Oh no, this code has a bug! What is wrong?',
                code: 'class Dog:\n    def __init__(name):\n        self.name = name',
                options: [
                    'self is missing from the parameter list',
                    'class should be written in capitals',
                    '__init__ cannot store text',
                    'Nothing, it works fine'
                ],
                answer: 0,
                explain: 'Every method needs self as its first parameter: def __init__(self, name):'
            },
            {
                type: 'type',
                prompt: 'Your turn! Type the line that creates a Dog object called rex from the name "Rex".',
                answers: ['rex = Dog("Rex")', "rex = Dog('Rex')"],
                isCode: true,
                placeholder: 'Type your code…',
                explain: 'Calling the class like a function builds an object; the name goes in the brackets.'
            },
            {
                type: 'choice',
                prompt: 'What does this code show?',
                code: 'class Counter:\n    def __init__(self):\n        self.n = 0\n\n    def add(self):\n        self.n = self.n + 1\n\nc = Counter()\nc.add()\nc.add()\nprint(c.n)',
                options: ['2', '0', '1', 'add'],
                answer: 0,
                explain: 'Each add() increases that object\'s n by one, so after two calls c.n is 2.'
            },
            {
                type: 'choice',
                prompt: 'What does this code show?',
                code: 'class Dog:\n    def __init__(self, name):\n        self.name = name\n\na = Dog("Ace")\nb = Dog("Boo")\nprint(a.name)\nprint(b.name)',
                options: ['Ace then Boo', 'Ace then Ace', 'Boo then Boo', 'Error'],
                answer: 0,
                explain: 'Each object stores its own name, so printing each one shows its own value.'
            }
        ]
    },

    /* ---------------- UNIT 6 · PRACTICE ---------------- */
    'practice-u6': {
        title: 'Real Code Workout',
        icon: 'zap',
        blurb: 'Ten mixed questions on errors, modules and classes. No new ideas, just reps.',
        xp: 20,

        intro: [
            {
                icon: 'zap',
                title: 'Practice time',
                text: [
                    'Everything here comes from Unit 6: try and except, importing modules, and classes with attributes and methods.',
                    'A wrong answer costs a heart and comes back at the end, so read each question twice.'
                ]
            }
        ],

        questions: [
            {
                type: 'choice',
                prompt: 'What does this code show?',
                code: 'try:\n    print(int("two"))\nexcept ValueError:\n    print("nope")',
                options: ['nope', 'two', '0', 'Error'],
                answer: 0,
                explain: '"two" cannot become a number, so the ValueError is caught and nope is printed.'
            },
            {
                type: 'choice',
                prompt: 'What does this code show?',
                code: 'try:\n    print(8 / 2)\nexcept ZeroDivisionError:\n    print("nope")',
                options: ['4.0', 'nope', '4 then nope', 'Error'],
                answer: 0,
                explain: 'The division is fine, so the try block prints 4.0 and except is skipped.'
            },
            {
                type: 'type',
                prompt: 'What does this code show? Type it exactly.',
                code: 'import math\nprint(math.sqrt(49))',
                answers: ['7.0'],
                placeholder: 'Type the output…',
                explain: 'sqrt() returns a float, so the square root of 49 prints as 7.0.'
            },
            {
                type: 'choice',
                prompt: 'What does this code show?',
                code: 'import math\nprint(math.floor(5.2))',
                options: ['5', '6', '5.2', 'Error'],
                answer: 0,
                explain: 'floor() rounds down to the nearest whole number, which is 5.'
            },
            {
                type: 'choice',
                prompt: 'Which line correctly brings in just sqrt from math?',
                options: ['from math import sqrt', 'import sqrt from math', 'math.sqrt import', 'from sqrt import math'],
                answer: 0,
                explain: 'from module import name is the form that brings one name in directly.'
            },
            {
                type: 'choice',
                prompt: 'What does this code show?',
                code: 'class Cat:\n    def __init__(self, name):\n        self.name = name\n\nc = Cat("Momo")\nprint(c.name)',
                options: ['Momo', 'name', 'Cat', 'Error'],
                answer: 0,
                explain: 'The object stores the value it was created with, so c.name is Momo.'
            },
            {
                type: 'type',
                prompt: 'What does this code show? Type it exactly.',
                code: 'class Cat:\n    def __init__(self, name):\n        self.name = name\n\n    def speak(self):\n        print(self.name + " meows")\n\nc = Cat("Momo")\nc.speak()',
                answers: ['Momo meows'],
                placeholder: 'Type the output…',
                explain: 'speak() prints the object\'s own name followed by meows.'
            },
            {
                type: 'choice',
                prompt: 'Oh no, this code has a bug! What is wrong?',
                code: 'class Cat:\n    def __init__(self, name):\n        self.name = name\n\nc = Cat\nprint(c.name)',
                options: [
                    'Cat is used without brackets, so no object is created',
                    'name should be a number',
                    'print cannot show attributes',
                    'Nothing, it prints Momo'
                ],
                answer: 0,
                explain: 'Cat is the class itself. You must call it to build an object: c = Cat("Momo").'
            },
            {
                type: 'choice',
                prompt: 'What is the difference between a class and an object?',
                options: [
                    'A class is the blueprint; an object is one copy made from it',
                    'They are two names for the same thing',
                    'An object is the blueprint; a class is one copy',
                    'A class only holds text and an object only holds numbers'
                ],
                answer: 0,
                explain: 'The class describes the shape; each object made from it has its own data.'
            },
            {
                type: 'type',
                prompt: 'Your turn! Type the line that catches a ZeroDivisionError.',
                answers: ['except ZeroDivisionError:'],
                isCode: true,
                placeholder: 'Type your code…',
                explain: 'The except line names the error it handles and ends with a colon, just like if and for.'
            }
        ]
    },

    /* ---------------- UNIT 6 · QUIZ (course capstone) ---------------- */
    'trophy-u6': {
        title: 'Python Expert',
        icon: 'trophy',
        blurb: 'The capstone: 12 questions from Units 4 to 6. Score 80% to earn the title of Python expert.',
        pass: 80,
        xp: 80,
        doneTitle: "You're a Python expert!",

        intro: [
            {
                icon: 'trophy',
                title: 'The capstone',
                text: [
                    'Twelve questions from the last three units: lists and loops, text and dictionaries, errors, modules and classes.',
                    'Score 80% or more to finish the path. A wrong answer costs a heart and comes back at the end.'
                ]
            }
        ],

        questions: [
            {
                type: 'choice',
                prompt: 'What does this code show?',
                code: 'nums = [2, 4, 6]\nprint(nums[1])',
                options: ['4', '2', '6', 'Error'],
                answer: 0,
                explain: 'Index 1 is the second value in the list: 4.'
            },
            {
                type: 'type',
                prompt: 'What number does this print?',
                code: 'total = 0\nfor n in [2, 3, 5]:\n    total = total + n\nprint(total)',
                answers: ['10'],
                placeholder: 'Type the output…',
                explain: 'The loop adds every value: 2 + 3 + 5 = 10.'
            },
            {
                type: 'choice',
                prompt: 'What does this code show?',
                code: 'for n in range(5):\n    if n == 2:\n        break\n    print(n)',
                options: ['0 then 1', '0, 1, 2', '2', '0 through 4'],
                answer: 0,
                explain: 'The break fires when n is 2, before that pass prints, so only 0 and 1 appear.'
            },
            {
                type: 'choice',
                prompt: 'What does this code show?',
                code: 'n = 0\nwhile n < 2:\n    print("go")\n    n = n + 1',
                options: ['go twice', 'go once', 'go forever', 'Nothing'],
                answer: 0,
                explain: 'The condition is True for n = 0 and n = 1, so the body runs twice and then stops.'
            },
            {
                type: 'type',
                prompt: 'What does this code show? Type it exactly.',
                code: 'print("python"[0:3])',
                answers: ['pyt'],
                placeholder: 'Type the output…',
                explain: 'The slice takes indexes 0, 1 and 2: pyt.'
            },
            {
                type: 'choice',
                prompt: 'What does this code show?',
                code: 'name = "Ada"\nscore = 3\nprint(f"{name} {score}")',
                options: ['Ada 3', 'name score', 'Ada 0', 'Error'],
                answer: 0,
                explain: 'The f-string replaces each pair of braces with the value it names, giving Ada 3.'
            },
            {
                type: 'choice',
                prompt: 'What does this code show?',
                code: 'd = {"a": 1}\nd["b"] = 2\nprint(d["b"])',
                options: ['2', '1', 'b', 'KeyError'],
                answer: 0,
                explain: 'Writing to a new key adds the pair, so d["b"] is 2.'
            },
            {
                type: 'choice',
                prompt: 'What does this code show?',
                code: 'd = {"a": 1}\nprint(d.get("z", 0))',
                options: ['0', '1', 'None', 'KeyError'],
                answer: 0,
                explain: '.get() returns the default when the key is missing, so no error and 0 is printed.'
            },
            {
                type: 'choice',
                prompt: 'What does this code show?',
                code: 'try:\n    print(int("oops"))\nexcept ValueError:\n    print("caught")',
                options: ['caught', 'oops', '0', 'Error'],
                answer: 0,
                explain: 'The conversion fails, the ValueError is caught, and caught is printed.'
            },
            {
                type: 'type',
                prompt: 'What does this code show? Type it exactly.',
                code: 'import math\nprint(math.sqrt(64))',
                answers: ['8.0'],
                placeholder: 'Type the output…',
                explain: 'square root of 64 is 8, and sqrt() always returns a float: 8.0.'
            },
            {
                type: 'choice',
                prompt: 'What does this code show?',
                code: 'class Pet:\n    def __init__(self, name):\n        self.name = name\n\np = Pet("Zip")\nprint(p.name)',
                options: ['Zip', 'name', 'Pet', 'Error'],
                answer: 0,
                explain: '__init__ stores the name on the object, so p.name is Zip.'
            },
            {
                type: 'choice',
                prompt: 'Which line correctly defines a method called run on a class?',
                options: ['def run(self):', 'def run():', 'method run(self):', 'run(self) def:'],
                answer: 0,
                explain: 'A method is a function inside a class, and it always takes self as its first parameter.'
            }
        ]
    }
});
