// What is asked in an interview and at the end of a degree. Everything is written beforehand: no model is asked. In each line stands the question, then the right answer, then two wrong ones; the page mixes them. Plain facts only, and nothing that changes from year to year.
export type Q = [ask: string, right: string, wrong: string, wrong2: string]
export const QUESTIONS: Record<string, Q[]> = {
  work: [
    ['A customer says that the bill is wrong. What do you do first?', 'Go through the bill together with them', 'Say that bills are never wrong', 'Send them to another counter'],
    ['You will be late for your shift. What is best?', 'Call before it begins and say when you will be there', 'Come late and say nothing', 'Ask a friend to say that you are ill'],
    ['You have made a mistake that nobody has seen yet. What now?', 'Tell it at once, so that it can be put right', 'Wait whether somebody finds it', 'Put it on somebody who is not there'],
    ['Two things are urgent, and there is time for one. What do you do?', 'Ask which of them matters more, and say what has to wait', 'Do neither, until somebody decides', 'Do the easier one and say nothing'],
    ['Somebody new does not know how the work goes. You', 'show it once, and let them try', 'do it for them every day', 'tell the others how slow they are'],
    ['You find a purse at your place of work. You', 'hand it in and say where it lay', 'keep it if nobody asks', 'leave it where it is'],
  ],
  accounts: [
    ['Sales were ₹50,000 and costs ₹38,000. The profit is', '₹12,000', '₹88,000', '₹22,000'],
    ['What is always true of the two sides of a balance sheet?', 'They are equal', 'The left one is larger', 'The right one is larger'],
    ['18% tax on ₹1,000 is', '₹180', '₹118', '₹18'],
    ['An invoice is', 'a bill that asks for money', 'a receipt for money that was paid', 'a letter to the bank'],
    ['Money that customers still owe to a shop is', 'something the shop has', 'a debt of the shop', 'a loss'],
    ['Buying for ₹80 and selling for ₹100 makes a margin on the price of', '20%', '25%', '80%'],
    ['A cash book is written', 'every day, as the money comes and goes', 'once a year', 'only when something is missing'],
  ],
  business: [
    ['Rent that has to be paid whether anything is sold or not is', 'a fixed cost', 'a variable cost', 'a profit'],
    ['A stall sells chai for ₹12, and each cup costs ₹7. To earn ₹500 it has to sell', '100 cups', '42 cups', '72 cups'],
    ['When a price goes up and nothing else changes, people usually buy', 'less', 'more', 'the same'],
    ['The point at which costs and income are equal is called', 'break-even', 'overdraft', 'dividend'],
    ['A good reason to hire one more person is', 'that customers wait and leave', 'that the shop next door did', 'that it is Monday'],
    ['A company is short of cash although it makes a profit. A likely cause is', 'that customers pay late', 'that it sells too little on credit', 'that it has no debts'],
    ['Putting all savings into one single thing is', 'risky', 'safe', 'the same as keeping cash'],
  ],
  computers: [
    ['What does a loop do in a program?', 'It repeats some steps', 'It ends the program', 'It draws a circle'],
    ['A list is counted from 0. What is the number of its third item?', '2', '3', '1'],
    ['How many values can one bit have?', '2', '8', '10'],
    ['Eight bits are', 'one byte', 'one kilobyte', 'one pixel'],
    ['A program worked yesterday and fails today. The best first step is', 'to look at what has changed', 'to write it all again', 'to switch the screen off'],
    ['Why are passwords stored as a hash and not as they are?', 'So that a thief of the data cannot read them', 'So that they take more room', 'So that they are easier to remember'],
    ['To find a name in a sorted list quickly, one', 'looks in the middle and drops one half, again and again', 'always reads from the start', 'sorts it again first'],
    ['A test of a program is there', 'to show when something breaks', 'to make it slower', 'to hide mistakes'],
  ],
  medicine: [
    ['How many chambers has the human heart?', 'Four', 'Two', 'Three'],
    ['Which part of the blood carries the oxygen?', 'The red blood cells', 'The platelets', 'The plasma'],
    ['The normal temperature of the body is about', '37 °C', '32 °C', '42 °C'],
    ['Antibiotics work against', 'bacteria', 'viruses', 'every illness'],
    ['Which organ makes insulin?', 'The pancreas', 'The liver', 'The kidney'],
    ['What is done first before every patient is touched?', 'The hands are washed', 'The bill is written', 'The light is switched off'],
    ['The largest organ of the body is', 'the skin', 'the heart', 'the stomach'],
    ['Malaria is passed on by', 'mosquitoes', 'cold water', 'dust'],
  ],
  nursing: [
    ['Where does one usually feel the pulse?', 'At the wrist', 'At the elbow', 'At the knee'],
    ['Before giving a medicine a nurse checks', 'the patient, the medicine, the dose and the time', 'only the colour', 'only the price'],
    ['A cut bleeds. The first thing is to', 'press a clean cloth on it', 'pour hot water on it', 'leave it open and wait'],
    ['Somebody who lies in bed for long is turned regularly', 'so that the skin does not become sore', 'so that the bed stays flat', 'so that they wake up'],
    ['Used needles go', 'into a hard box of their own', 'into the paper bin', 'into a drawer'],
    ['A small burn is cooled with', 'cool running water', 'butter', 'toothpaste'],
  ],
  law: [
    ['Until it is proven otherwise, somebody who is accused is', 'innocent', 'guilty', 'a witness'],
    ['The Constitution of India came into force on', '26 January 1950', '15 August 1947', '2 October 1950'],
    ['Who signs a contract is bound by', 'what stands in it', 'what was said before only', 'nothing, if it was not read'],
    ['The highest court of India sits in', 'New Delhi', 'Mumbai', 'Kolkata'],
    ['A judge who knows one side well should', 'leave the case to another judge', 'decide for that side', 'say nothing about it'],
    ['An appeal is', 'asking a higher court to look again', 'a fine', 'the first hearing'],
    ['The right to education in the Constitution is for children of', '6 to 14 years', '3 to 6 years', '16 to 21 years'],
  ],
  teaching: [
    ['A child has not understood. A good teacher', 'explains it in another way', 'says it again, only louder', 'goes on to the next page'],
    ['One half and one quarter make together', 'three quarters', 'two sixths', 'one eighth'],
    ['Plants make their food from light, water and', 'carbon dioxide', 'nitrogen', 'salt'],
    ['Which planet is closest to the sun?', 'Mercury', 'Venus', 'Mars'],
    ['A question at the end of a lesson shows the teacher', 'what the class has understood', 'who is the loudest', 'how late it is'],
    ['The capital of Maharashtra is', 'Mumbai', 'Pune', 'Nashik'],
    ['7 times 8 is', '56', '54', '64'],
  ],
  driving: [
    ['On which side of the road does one drive in India?', 'On the left', 'On the right', 'In the middle'],
    ['An ambulance with its siren comes from behind. You', 'make way at once', 'drive faster before it', 'stop where you are in the middle of the road'],
    ['In heavy rain the way until the car stands is', 'longer', 'shorter', 'the same'],
    ['At a zebra crossing with people on it one', 'stops', 'blows the horn and goes on', 'drives around them'],
    ['Before one changes the lane, one', 'looks into the mirror and shows it with the indicator', 'closes the window', 'brakes hard'],
    ['A yellow light after the green one means', 'stop, if you still can', 'go faster', 'the signal is broken'],
  ],
  arts: [
    ['Blue and yellow paint make', 'green', 'purple', 'orange'],
    ['Warli painting comes from the people of', 'Maharashtra', 'Kerala', 'Punjab'],
    ['"Lights, camera, ..." What comes next on a film set?', 'action', 'applause', 'cut'],
    ['A tabla is', 'a pair of drums', 'a flute', 'a string instrument'],
    ['The first full-length Indian feature film, Raja Harishchandra, was made by', 'Dadasaheb Phalke', 'Satyajit Ray', 'Guru Dutt'],
    ['Things far away are drawn', 'smaller', 'larger', 'always in the middle'],
    ['The seven notes of Indian music begin with', 'Sa', 'Do', 'Pa'],
  ],
  cooking: [
    ['The safest place for raw fish is', 'the coldest place of the fridge', 'beside the stove', 'in the sun'],
    ['Poha is made from', 'flattened rice', 'wheat flour', 'potatoes'],
    ['The knife for raw chicken is used for salad', 'only after it has been washed with soap', 'at once', 'never again'],
    ['What makes an idli soft and light?', 'A batter that has fermented', 'A lot of oil', 'Cold water at the end'],
    ['Ghee is', 'butter that has been melted and cleared', 'a kind of cheese', 'thick cream'],
  ],
  service: [
    ['A guest cannot read the menu. You', 'read it to them and ask what they like', 'bring the most expensive dish', 'come back later'],
    ['Somebody in a wheelchair comes to a step. You', 'ask whether and how you can help', 'push without a word', 'look the other way'],
    ['A child stands alone in a crowd and cries. You', 'stay with the child and call the staff or the police', 'take the child home', 'walk on'],
    ['Wet rubbish is', 'kitchen waste', 'paper', 'glass'],
    ['The number for emergencies in India is', '112', '555', '001'],
  ],
}
/** For whom which questions are right: the course of a trade, and plain questions about work for everybody. */
export const field = (course: string) => QUESTIONS[course] ? course : 'work'
/** `n` questions, mixed by chance, with their answers mixed too: [question, answers, which one is right]. */
export function papers(course: string, n: number, r: () => number = Math.random, general = true): { ask: string; say: string[]; right: number }[] {
  const mix = <T,>(list: T[]) => { const a = [...list]; for (let i = a.length - 1; i > 0; i--) { const j = Math.min(i, Math.floor(r() * (i + 1))); [a[i], a[j]] = [a[j], a[i]] } return a }
  const own = mix(QUESTIONS[field(course)]), some = general ? mix(QUESTIONS.work).filter(q => !own.includes(q)) : [], main = own.slice(0, Math.max(1, n - 2)), all = mix([...main, ...some, ...own.slice(main.length)].slice(0, n))
  return all.map(([ask, right, ...wrong]) => { const say = mix([right, ...wrong]); return { ask, say, right: say.indexOf(right) } })
}
