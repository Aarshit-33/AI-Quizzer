import { Types } from 'mongoose';
import type { DIFFICULTIES } from './models.ts';

// The correct option comes first here, because that is easier to read and check. It is moved below.
type Entry = [topic: string, text: string, options: [correct: string, string, string, string], hint: string, explanation: string];

const quiz = (number: number, title: string, difficulty: (typeof DIFFICULTIES)[number], entries: Entry[]) => ({
    _id: new Types.ObjectId(String(number).padStart(24, '0')),
    title,
    difficulty,
    source: 'LIBRARY' as const,
    questions: entries.map(([topic, text, [correct, ...wrong], hint, explanation], i) => {
        const correctIndex = (i * 3 + number) % 4;
        return { _id: new Types.ObjectId(String(number * 1000 + i).padStart(24, '0')), topic, text, options: wrong.toSpliced(correctIndex, 0, correct), correctIndex, hint, explanation };
    }),
});

/** Quizzes that work without the AI. */
export const LIBRARY = [
    quiz(1, 'The solar system', 'EASY', [
        ['Planets', 'Which planet is the largest in our solar system?', ['Jupiter', 'Saturn', 'Neptune', 'Earth'], 'It has a storm called the Great Red Spot.', 'Jupiter is more than twice as heavy as all other planets together.'],
        ['Planets', 'Which planet is closest to the Sun?', ['Mercury', 'Venus', 'Mars', 'Earth'], 'It shares its name with a metal that is liquid at room temperature.', 'Mercury circles the Sun in only 88 days, closer than any other planet.'],
        ['Planets', 'What is the hottest planet in our solar system?', ['Venus', 'Mercury', 'Mars', 'Jupiter'], 'Being closest to the Sun is not enough. Think about which planet traps heat.', "Venus has a thick carbon dioxide atmosphere that holds the heat in, so it is hotter than Mercury, at about 465 °C."],
        ['The Moon', 'What does the Moon do to the oceans on Earth?', ['It causes tides', 'It causes waves', 'It makes them salty', 'It warms them'], 'It happens about twice a day on most coasts.', "The Moon's gravity pulls on the water, which causes high and low tides. Most waves come from wind."],
        ['Asteroids', 'Between which two planets is the main asteroid belt?', ['Mars and Jupiter', 'Earth and Mars', 'Jupiter and Saturn', 'Venus and Earth'], 'It lies between the rocky planets and the gas giants.', 'The belt separates the four small rocky planets from the giant ones.'],
    ]),
    quiz(2, 'JavaScript basics', 'MEDIUM', [
        ['JavaScript types', 'What does `typeof null` return?', ['"object"', '"null"', '"undefined"', '"boolean"'], 'It is a famous old mistake in the language that was never fixed.', 'It returns "object". Fixing this would break existing websites, so it stayed.'],
        ['JavaScript types', 'What is the difference between `==` and `===`?', ['`===` does not convert types', '`==` is only for numbers', '`===` compares only the types', 'There is none'], 'Compare the number 1 with the text "1".', '`1 == "1"` is true because the text is converted first. `1 === "1"` is false because the types differ.'],
        ['Array methods', 'What does `[1, 2, 3].map((n) => n * 2)` return?', ['[2, 4, 6]', '[1, 2, 3]', '12', 'undefined'], 'The function runs once for each item.', '`map` returns a new array with the result for each item. The old array stays the same.'],
        ['Promises', 'When does the code in a `.then()` callback run?', ['After the current code has finished', 'Immediately', 'Only if the promise failed', 'Before the promise is done'], 'Even a promise that is already done makes its callback wait.', 'Promise callbacks wait in the microtask queue, which runs after the current code has finished.'],
        ['JavaScript variables', 'What can you do with an object declared with `const`?', ['Change its properties', 'Assign a new object to it', 'Nothing, it is frozen', 'Declare it again in the same block'], '`const` protects the name, not the content.', '`const` stops you from assigning something new to the name. Use `Object.freeze` to protect the properties.'],
    ]),
    quiz(3, 'SQL and databases', 'MEDIUM', [
        ['SQL grouping', 'Which clause filters groups after GROUP BY?', ['HAVING', 'WHERE', 'ORDER BY', 'DISTINCT'], 'WHERE runs too early for this.', 'WHERE filters rows before they are grouped. HAVING filters the finished groups.'],
        ['SQL joins', 'What does a LEFT JOIN return?', ['All rows from the left table, plus matches from the right', 'Only rows that match in both tables', 'All rows from the right table', 'Every possible pair of rows'], 'Rows without a match are not lost on one side.', 'Rows from the left table without a match are kept, with NULL in the columns of the right table.'],
        ['Indexes', 'What is the main cost of adding an index?', ['Writes become slower', 'Reads become slower', 'The table can not be joined', 'Rows must be unique'], 'The database must keep it up to date.', 'Every insert, update and delete must also change the index. Searches become faster in return.'],
        ['Transactions', 'What does "atomic" mean for a transaction?', ['All of its changes are saved, or none', 'It runs very fast', 'It can not be read by others', 'It changes only one row'], 'Think of a bank transfer that fails halfway.', 'If one step fails, all steps are undone. Money can not leave one account without arriving in the other.'],
        ['NULL values', 'What is the result of `NULL = NULL` in SQL?', ['NULL', 'TRUE', 'FALSE', 'An error'], 'NULL means "unknown".', 'Comparing two unknown values gives an unknown result. Use IS NULL to look for missing values.'],
    ]),
    quiz(4, 'How microservices work', 'HARD', [
        ['API gateways', 'What is a main job of an API gateway?', ['One entry point that checks and routes requests', 'Storing the data of all services', 'Compiling the services', 'Replacing the load on databases with files'], 'Clients should not have to know each service.', 'A gateway receives all requests, applies shared rules such as login checks and rate limits, and passes each request to the right service.'],
        ['Service design', 'Why should each service own its data?', ['Services can change without breaking each other', 'It uses less storage', 'Databases can not be shared', 'It makes joins faster'], 'Imagine two teams changing one table.', 'With a shared table, a change for one service can break another. The price is that data can no longer be joined in one query.'],
        ['Resilience', 'What does a circuit breaker do?', ['Stops calling a service that keeps failing', 'Restarts a server without power', 'Encrypts the calls between services', 'Splits one request into many'], 'The name comes from the fuse box at home.', 'After several failures it answers with an error immediately. This gives the broken service time to recover and keeps the caller fast.'],
        ['Login tokens', 'Why sign a login token with a private key and check it with a public key?', ['Services can check tokens but not create them', 'It makes tokens shorter', 'Tokens never expire', 'The content of the token becomes secret'], 'What could a hacked service do if it had the signing key?', 'Only the login service has the private key. The content of the token is still readable by anyone, so it must not contain secrets.'],
        ['Resilience', 'What does "idempotent" mean?', ['Doing it twice has the same effect as doing it once', 'It never fails', 'It runs in parallel', 'It needs no login'], 'Think of pressing a lift button again.', 'It makes retries safe. If a reply gets lost, the caller can simply send the same request again.'],
    ]),
];
