/* ============================================================
   CodeVent Labs — Python course content, Unit 3
   Functions, start to finish: defining with def, parameters,
   return values, a practice set and the course finale quiz.

   Same lesson shape as lessons.js: intro cards then questions,
   with choice and type answers. Loaded after lessons.js, it merges
   into the LESSONS map the player reads.
   ============================================================ */

Object.assign(LESSONS, {
    /* ---------------- UNIT 3 · LESSON 1 ---------------- */
    'l3-1': {
        title: 'Name Your Own Command',
        icon: 'zap',
        blurb: 'Write your own command with def, then use it like print().',

        intro: [
            {
                icon: 'zap',
                title: 'A command with your name on it',
                text: [
                    'So far every command you used came built into Python, like print(). A function is a command you build yourself.',
                    'You write it once, and then you can use it as many times as you like.'
                ],
                code: 'def cheer():\n    print("Go team!")'
            },
            {
                icon: 'eye',
                title: 'Defining is not running',
                text: [
                    'The def line gives the function a name and a body. It does not run the body yet, so nothing appears on screen.',
                    'To run it, call it by writing its name with brackets: cheer()'
                ],
                code: 'def cheer():\n    print("Go team!")\n\ncheer()\ncheer()',
                output: 'Go team!\nGo team!'
            },
            {
                icon: 'book',
                title: 'A recipe in the book',
                text: [
                    'A function is like a recipe. The def line is the recipe card and calling it is the cooking.',
                    'The def line ends with a colon, and everything indented under it is the body that runs when you call it.'
                ],
                code: 'def hello():\n    print("Hi")\n    print("Welcome")\n\nhello()',
                output: 'Hi\nWelcome'
            },
            {
                icon: 'check',
                title: 'Why bother?',
                text: [
                    'If you want to change a greeting, you change one line instead of twenty. That is the whole point of a function.',
                    'Named steps also make a long program easy to read: greet(), draw_board(), game_over().'
                ],
                code: 'def greet():\n    print("Hello, coder!")\n\ngreet()',
                output: 'Hello, coder!'
            }
        ],

        questions: [
            {
                type: 'choice',
                prompt: 'What does def do?',
                options: [
                    'Creates a function you can call by name',
                    'Prints the function on the screen',
                    'Deletes a variable',
                    'Repeats a block forever'
                ],
                answer: 0,
                explain: 'def defines a function. Nothing runs until you call it with its name and brackets.'
            },
            {
                type: 'type',
                prompt: 'How many times does this code print Hi? Type the number.',
                code: 'def hi():\n    print("Hi")\n\nhi()\nhi()\nhi()',
                answers: ['3'],
                placeholder: 'Type a number…',
                explain: 'The body is written once, but it is called three times, so Hi appears three times.'
            },
            {
                type: 'choice',
                prompt: 'What does this code show?',
                code: 'def wave():\n    print("o/")\n\nwave()',
                options: ['o/', 'Nothing at all', 'wave', 'Error'],
                answer: 0,
                explain: 'The function is defined and then called once, so its body runs once and prints o/.'
            },
            {
                type: 'choice',
                prompt: 'This code shows nothing at all. Why?',
                code: 'def cheer():\n    print("Go!")',
                options: [
                    'The function is defined but never called',
                    'def is not a real Python word',
                    'print cannot be used inside a function',
                    'It needs a return statement'
                ],
                answer: 0,
                explain: 'Defining only stores the recipe. You must write cheer() somewhere to actually run it.'
            },
            {
                type: 'choice',
                prompt: 'Oh no, this code has a bug! What is wrong?',
                code: 'def cheer()\n    print("Go!")',
                options: [
                    'The def line is missing its colon',
                    'print should not be indented',
                    'cheer is not a real name',
                    'Nothing, it works fine'
                ],
                answer: 0,
                explain: 'A def line opens a block, so it needs a colon: def cheer():'
            },
            {
                type: 'type',
                prompt: 'Your turn! Type the line that defines a function called jump.',
                answers: ['def jump():'],
                isCode: true,
                placeholder: 'Type your code…',
                explain: 'def names the function and the empty brackets mean it takes nothing. The colon opens the body.'
            },
            {
                type: 'choice',
                prompt: 'What is the name of this function?',
                code: 'def draw_star():\n    print("*")',
                options: ['draw_star', 'def', '*', 'print'],
                answer: 0,
                explain: 'The name is the word after def. The brackets and colon are part of the line, not the name.'
            },
            {
                type: 'type',
                prompt: 'Your turn! Type the line that calls a function called jump.',
                answers: ['jump()'],
                isCode: true,
                placeholder: 'Type your code…',
                explain: 'A call is just the name and brackets: jump(). No def, no colon.'
            },
            {
                type: 'choice',
                prompt: 'Oh no, this code has a bug! What is wrong?',
                code: 'def say():\nprint("Hi")',
                options: [
                    'The print line must be indented under def',
                    'say is a reserved word',
                    'def needs no colon',
                    'Nothing, it works fine'
                ],
                answer: 0,
                explain: 'The body of a function is the indented block under the def line. Unindented print is outside the function.'
            },
            {
                type: 'choice',
                prompt: 'The body of a function is…',
                options: [
                    'The indented lines under the def line',
                    'Everything after the def line, indented or not',
                    'The name inside the brackets',
                    'Only the print() calls'
                ],
                answer: 0,
                explain: 'Indentation marks out the body. When the indentation stops, the function has ended.'
            }
        ]
    },

    /* ---------------- UNIT 3 · LESSON 2 ---------------- */
    'l3-2': {
        title: 'Fill in the Blanks',
        icon: 'megaphone',
        blurb: 'Send values into a function so one recipe works for many different cases.',

        intro: [
            {
                icon: 'package',
                title: 'A recipe with ingredients',
                text: [
                    'A function can take values from outside. You name them inside the brackets on the def line.',
                    'Those names are parameters: empty boxes that get filled each time you call the function.'
                ],
                code: 'def greet(name):\n    print("Hi, " + name)\n\ngreet("Ada")',
                output: 'Hi, Ada'
            },
            {
                icon: 'refresh-cw',
                title: 'Same recipe, new ingredient',
                text: [
                    'Call it with a different value and the same code works on that value instead.',
                    'One function, as many results as you need.'
                ],
                code: 'def greet(name):\n    print("Hi, " + name)\n\ngreet("Ada")\ngreet("Sam")',
                output: 'Hi, Ada\nHi, Sam'
            },
            {
                icon: 'sliders-horizontal',
                title: 'Two ingredients, two boxes',
                text: [
                    'Separate parameters with commas. The values you pass fill the boxes in the same order, left to right.',
                    'The value you pass in is called an argument. The name in the brackets is the parameter.'
                ],
                code: 'def add(a, b):\n    print(a + b)\n\nadd(2, 3)',
                output: '5'
            },
            {
                icon: 'eye',
                title: 'Order matters',
                text: [
                    'The first argument fills the first parameter, so swapping the values changes the answer.',
                    'subtract(10, 4) gives 6, but subtract(4, 10) gives -6.'
                ],
                code: 'def subtract(a, b):\n    print(a - b)\n\nsubtract(10, 4)',
                output: '6'
            },
            {
                icon: 'circle-alert',
                title: 'Every box must be filled',
                text: [
                    'If a function asks for one value and you call it with none, Python has nothing to put in the box and stops with an error.',
                    'The error message tells you the argument is missing, which is a useful clue.'
                ],
                code: 'def greet(name):\n    print("Hi, " + name)\n\ngreet()',
                output: 'TypeError: greet() missing 1 required positional argument'
            }
        ],

        questions: [
            {
                type: 'choice',
                prompt: 'What does this code show?',
                code: 'def shout(word):\n    print(word + "!")\n\nshout("Go")',
                options: ['Go!', 'Go', 'word!', 'Error'],
                answer: 0,
                explain: 'The argument Go fills the parameter word, so word + "!" becomes Go!.'
            },
            {
                type: 'type',
                prompt: 'What does this code show? Type it exactly.',
                code: 'def double(n):\n    print(n + n)\n\ndouble(4)',
                answers: ['8'],
                placeholder: 'Type the output…',
                explain: 'n becomes 4, so n + n is 4 + 4, which prints 8.'
            },
            {
                type: 'choice',
                prompt: 'What is a parameter?',
                options: [
                    'A name in the brackets that receives a value',
                    'A value the function prints',
                    'The name of the file the code lives in',
                    'A kind of loop'
                ],
                answer: 0,
                explain: 'The parameter is the label inside the brackets. The value you send in is the argument.'
            },
            {
                type: 'type',
                prompt: 'What does this code show? Type it exactly.',
                code: 'def greet(name):\n    print("Hi, " + name)\n\ngreet("Ada")',
                answers: ['Hi, Ada'],
                placeholder: 'Type the output…',
                explain: 'name becomes Ada, so the printed line is Hi, Ada.'
            },
            {
                type: 'choice',
                prompt: 'Oh no, this code has a bug! What is wrong?',
                code: 'def add(a, b):\n    print(a + b)\n\nadd(5)',
                options: [
                    'The function needs two values but only one was given',
                    'a + b cannot be printed',
                    'The function should be called with add()',
                    'Nothing, it works fine'
                ],
                answer: 0,
                explain: 'Both a and b must be filled, so the call needs two values, for example add(5, 2).'
            },
            {
                type: 'choice',
                prompt: 'What does this code show?',
                code: 'def subtract(a, b):\n    print(a - b)\n\nsubtract(4, 10)',
                options: ['-6', '6', '14', 'Error'],
                answer: 0,
                explain: 'The first value fills a and the second fills b, so this is 4 - 10, which is -6.'
            },
            {
                type: 'type',
                prompt: 'Your turn! Type the line that calls greet with the value Ada.',
                answers: ['greet("Ada")'],
                isCode: true,
                placeholder: 'Type your code…',
                explain: 'The argument goes inside the brackets of the call, in quotes because Ada is text.'
            },
            {
                type: 'choice',
                prompt: 'Which def takes two parameters?',
                options: ['def add(a, b):', 'def add(a):', 'def add():', 'def add(a + b):'],
                answer: 0,
                explain: 'Two names separated by a comma means two parameters. def add() takes none.'
            },
            {
                type: 'choice',
                prompt: 'What does this code show?',
                code: 'def show(n):\n    print(n)\n\nshow(7)',
                options: ['7', 'n', 'Nothing at all', 'Error'],
                answer: 0,
                explain: 'n becomes 7 inside the function, and print(n) shows 7.'
            },
            {
                type: 'type',
                prompt: 'How many arguments does this call pass? Type the number.',
                code: 'def add(a, b):\n    print(a + b)\n\nadd(2, 5)',
                answers: ['2'],
                placeholder: 'Type a number…',
                explain: 'Two values sit inside the brackets, so two arguments are passed and both boxes are filled.'
            }
        ]
    },

    /* ---------------- UNIT 3 · LESSON 3 ---------------- */
    'l3-3': {
        title: 'Give It Back',
        icon: 'gift',
        blurb: 'Use return to hand a value back so you can store it and build on it.',

        intro: [
            {
                icon: 'gift',
                title: 'print is not return',
                text: [
                    'print() shows a value on the screen. return hands the value back to the code that called the function.',
                    'A returned value can be stored in a variable and used again. A printed value is only seen once.'
                ],
                code: 'def square(n):\n    return n * n\n\nresult = square(4)\nprint(result)',
                output: '16'
            },
            {
                icon: 'calculator',
                title: 'Then build on it',
                text: [
                    'Because return gives a real value back, you can do maths with it or hand it to another function.',
                    'square(3) + square(4) is 9 + 16.'
                ],
                code: 'def square(n):\n    return n * n\n\nprint(square(3) + square(4))',
                output: '25'
            },
            {
                icon: 'eye',
                title: 'return stops the function',
                text: [
                    'As soon as Python reaches return, the function ends. Any lines after it never run.',
                    'That makes return handy for leaving early when something is wrong.'
                ],
                code: 'def check(n):\n    if n < 0:\n        return "no"\n    return "yes"\n\nprint(check(-2))',
                output: 'no'
            },
            {
                icon: 'circle-alert',
                title: 'No return means None',
                text: [
                    'A function with no return hands back a special value called None.',
                    'If a variable holds None, you probably forgot the return.'
                ],
                code: 'def greet(name):\n    print("Hi, " + name)\n\nresult = greet("Ada")\nprint(result)',
                output: 'Hi, Ada\nNone'
            }
        ],

        questions: [
            {
                type: 'choice',
                prompt: 'What does return do?',
                options: [
                    'Sends a value back to whoever called the function',
                    'Shows the value on the screen',
                    'Ends the whole program',
                    'Starts a loop'
                ],
                answer: 0,
                explain: 'return ends the function and hands its value back, ready to be stored or printed.'
            },
            {
                type: 'type',
                prompt: 'What does this code show? Type it exactly.',
                code: 'def double(n):\n    return n * 2\n\nprint(double(5))',
                answers: ['10'],
                placeholder: 'Type the output…',
                explain: 'double(5) returns 10, and print() then shows it.'
            },
            {
                type: 'choice',
                prompt: 'What does this code show?',
                code: 'def add(a, b):\n    return a + b\n\nx = add(2, 3)\nprint(x)',
                options: ['5', '2', '3', 'None'],
                answer: 0,
                explain: 'add(2, 3) returns 5, which is stored in x and then printed.'
            },
            {
                type: 'choice',
                prompt: 'What is the difference between print and return?',
                options: [
                    'print shows a value, return hands it back',
                    'They do exactly the same job',
                    'return shows a value, print hands it back',
                    'print only works inside a function'
                ],
                answer: 0,
                explain: 'print puts text on the screen. return gives a value back to the program so it can carry on using it.'
            },
            {
                type: 'type',
                prompt: 'What does this code show? Type it exactly.',
                code: 'def name():\n    return "Ada"\n\nprint(name())',
                answers: ['Ada'],
                placeholder: 'Type the output…',
                explain: 'name() returns the text Ada, and print() shows it without quote marks.'
            },
            {
                type: 'choice',
                prompt: 'What does this code show?',
                code: 'def f(n):\n    return n + 1\n\nprint(f(2))',
                options: ['3', '2', 'None', 'Error'],
                answer: 0,
                explain: 'f(2) returns 2 + 1, which is 3, and print() shows it.'
            },
            {
                type: 'choice',
                prompt: 'What does this code show?',
                code: 'def greet(n):\n    print("Hi")\n\nprint(greet("Ada"))',
                options: ['Hi then None', 'Hi', 'None', 'Error'],
                answer: 0,
                explain: 'The function prints Hi but returns nothing, so the outer print shows None.'
            },
            {
                type: 'type',
                prompt: 'Your turn! Type the line that returns n doubled.',
                answers: ['return n * 2', 'return n*2', 'return 2 * n', 'return 2*n'],
                isCode: true,
                placeholder: 'Type your code…',
                explain: 'return n * 2 hands the doubled value back instead of printing it.'
            },
            {
                type: 'choice',
                prompt: 'Which function hands back a value you can store?',
                options: [
                    'def area(w, h): return w * h',
                    'def area(w, h): print(w * h)',
                    'def area(w, h): pass',
                    'def area(): print("area")'
                ],
                answer: 0,
                explain: 'Only the version with return gives a value back. print shows it and hands back None.'
            },
            {
                type: 'choice',
                prompt: 'What does this function hand back?',
                code: 'def f():\n    return 1\n    print("never")',
                options: ['1', '1 and never', 'Nothing', 'Error'],
                answer: 0,
                explain: 'return ends the function straight away, so the print line never runs.'
            }
        ]
    },

    /* ---------------- UNIT 3 · PRACTICE ---------------- */
    'practice-u3': {
        title: 'Functions Workout',
        icon: 'zap',
        blurb: 'Ten mixed questions on def, arguments and return. No new ideas, just reps.',
        xp: 20,

        intro: [
            {
                icon: 'zap',
                title: 'Practice time',
                text: [
                    'Everything here comes from Unit 3: defining with def, passing arguments and returning values.',
                    'A wrong answer costs a heart and comes back at the end, so read each question twice.'
                ]
            }
        ],

        questions: [
            {
                type: 'choice',
                prompt: 'What does this code show?',
                code: 'def cheer():\n    print("Yes!")\n\ncheer()',
                options: ['Yes!', 'Nothing at all', 'cheer', 'Error'],
                answer: 0,
                explain: 'The function is defined and then called once, so Yes! appears once.'
            },
            {
                type: 'type',
                prompt: 'How many times does this print Go? Type the number.',
                code: 'def go():\n    print("Go")\n\ngo()\ngo()',
                answers: ['2'],
                placeholder: 'Type a number…',
                explain: 'The body is written once and called twice, so it prints twice.'
            },
            {
                type: 'choice',
                prompt: 'What does this code show?',
                code: 'def show(word):\n    print(word)\n\nshow("Taco")',
                options: ['Taco', 'word', 'Nothing at all', 'Error'],
                answer: 0,
                explain: 'The argument Taco fills the parameter word, so print(word) shows Taco.'
            },
            {
                type: 'type',
                prompt: 'What does this code show? Type it exactly.',
                code: 'def triple(n):\n    print(n * 3)\n\ntriple(2)',
                answers: ['6'],
                placeholder: 'Type the output…',
                explain: 'n becomes 2, and 2 * 3 is 6.'
            },
            {
                type: 'choice',
                prompt: 'What does this code show?',
                code: 'def half(n):\n    return n / 2\n\nprint(half(10))',
                options: ['5.0', '5', '10', 'None'],
                answer: 0,
                explain: 'Division with / gives a float, so half(10) returns 5.0.'
            },
            {
                type: 'choice',
                prompt: 'Oh no, this code has a bug! What is wrong?',
                code: 'def greet(name)\n    print("Hi, " + name)',
                options: [
                    'The def line is missing its colon',
                    'name is not a valid parameter',
                    'print cannot join text',
                    'Nothing, it works fine'
                ],
                answer: 0,
                explain: 'Every def line ends with a colon: def greet(name):'
            },
            {
                type: 'type',
                prompt: 'What does this code show? Type it exactly.',
                code: 'def answer():\n    return 42\n\nprint(answer())',
                answers: ['42'],
                placeholder: 'Type the output…',
                explain: 'answer() returns 42 and print() shows it.'
            },
            {
                type: 'choice',
                prompt: 'What does this code show?',
                code: 'def greet(n):\n    print("Hi")\n\nx = greet("Ada")\nprint(x)',
                options: ['Hi then None', 'Hi', 'Ada', 'Error'],
                answer: 0,
                explain: 'The function prints Hi but returns nothing, so x holds None and the second print shows None.'
            },
            {
                type: 'choice',
                prompt: 'Which keyword defines a function in Python?',
                options: ['def', 'func', 'function', 'define'],
                answer: 0,
                explain: 'Python uses def, short for define. func and function are used in other languages.'
            },
            {
                type: 'type',
                prompt: 'Your turn! Type the line that returns the value of a plus b.',
                answers: ['return a + b', 'return a+b', 'return b + a', 'return b+a'],
                isCode: true,
                placeholder: 'Type your code…',
                explain: 'return a + b hands the sum back to the caller instead of printing it.'
            }
        ]
    },

    /* ---------------- UNIT 3 · QUIZ (course finale) ---------------- */
    'trophy-u3': {
        title: 'Course Finale',
        icon: 'trophy',
        blurb: 'The last boss: 12 questions from all three units. Score 80% to finish Python Foundations.',
        pass: 80,
        xp: 60,
        doneTitle: 'Python Foundations complete!',

        intro: [
            {
                icon: 'trophy',
                title: 'The finale',
                text: [
                    'Twelve questions from all three units: print and variables, decisions and loops, then functions.',
                    'Score 80% or more to finish the course. A wrong answer costs a heart and comes back at the end.'
                ]
            }
        ],

        questions: [
            {
                type: 'choice',
                prompt: 'What does this code show?',
                code: 'print(6 + 3)\nprint("6" + "3")',
                options: ['9 then 63', '63 then 9', '9 then 9', 'Error'],
                answer: 0,
                explain: 'Numbers get added, strings get joined end to end, so 9 comes first and 63 second.'
            },
            {
                type: 'type',
                prompt: 'What does this code show? Type it exactly.',
                code: 'x = 3\nx = x + 4\nprint(x)',
                answers: ['7'],
                placeholder: 'Type the output…',
                explain: 'The old 3 plus 4 is stored back into x, so 7 is printed.'
            },
            {
                type: 'choice',
                prompt: 'What is the type of the value 9.5?',
                options: ['float', 'int', 'str', 'bool'],
                answer: 0,
                explain: 'A number with a decimal point is a float. 9 would be an int and "9.5" would be a str.'
            },
            {
                type: 'choice',
                prompt: 'What does this code show?',
                code: 'n = 7\nif n > 10:\n    print("big")\nelif n > 5:\n    print("medium")\nelse:\n    print("small")',
                options: ['medium', 'big', 'small', 'Error'],
                answer: 0,
                explain: '7 fails the first question but passes the second, so medium is printed.'
            },
            {
                type: 'type',
                prompt: 'How many times does this loop print Hi? Type the number.',
                code: 'for i in range(3):\n    print("Hi")',
                answers: ['3'],
                placeholder: 'Type a number…',
                explain: 'range(3) gives three numbers, so the body runs three times.'
            },
            {
                type: 'choice',
                prompt: 'What does this code show?',
                code: 'total = 0\nfor i in range(3):\n    total = total + i\nprint(total)',
                options: ['3', '6', '2', '0'],
                answer: 0,
                explain: 'i is 0, then 1, then 2, so total goes 0, 1, 3 and 3 is printed.'
            },
            {
                type: 'choice',
                prompt: 'Oh no, this code has a bug! What is wrong?',
                code: 'def add(a, b):\n    print(a + b)\n\nadd(2)',
                options: [
                    'The call needs two values, not one',
                    'a + b cannot be printed',
                    'def add(a, b) is invalid',
                    'Nothing, it works fine'
                ],
                answer: 0,
                explain: 'Both parameters must be filled, so the call should be add(2, 3) or similar.'
            },
            {
                type: 'type',
                prompt: 'What does this code show? Type it exactly.',
                code: 'def greet(name):\n    print("Hi, " + name)\n\ngreet("Sam")',
                answers: ['Hi, Sam'],
                placeholder: 'Type the output…',
                explain: 'name becomes Sam, so the text printed is Hi, Sam.'
            },
            {
                type: 'choice',
                prompt: 'What does this code show?',
                code: 'def square(n):\n    return n * n\n\nprint(square(3) + 1)',
                options: ['10', '7', '9', 'None'],
                answer: 0,
                explain: 'square(3) returns 9, and 9 + 1 is 10.'
            },
            {
                type: 'choice',
                prompt: 'What does this code show?',
                code: 'def check(n):\n    print("checking")\n\nprint(check(1))',
                options: ['checking then None', 'checking', 'None', 'Error'],
                answer: 0,
                explain: 'The function prints checking but has no return, so it hands back None.'
            },
            {
                type: 'type',
                prompt: 'How many lines does this code print? Type the number.',
                code: 'for i in range(2):\n    print("Go")\nprint("Done")',
                answers: ['3'],
                placeholder: 'Type a number…',
                explain: 'The indented print runs twice, then the unindented print runs once: three lines in all.'
            },
            {
                type: 'choice',
                prompt: 'Which line correctly defines a function that takes one value?',
                options: ['def show(x):', 'def show[x]:', 'show(x) def:', 'def show x:'],
                answer: 0,
                explain: 'def, the name, round brackets around the parameter, then a colon.'
            }
        ]
    }
});
