export const FINANCE_QUOTE_TOPICS = [
  "Compounding",
  "Spending",
  "Investing",
  "Risk",
  "Debt",
  "Psychology",
  "Wealth",
] as const;

export type FinanceQuoteTopic = (typeof FINANCE_QUOTE_TOPICS)[number];

export interface FinanceQuote {
  id: string;
  text: string;
  author: string;
  topic: FinanceQuoteTopic;
}

export const FINANCE_QUOTES_BANK: readonly FinanceQuote[] = [
  // Compounding (13)
  {
    id: "cmp-01",
    text: "The first rule of compounding: Never interrupt it unnecessarily.",
    author: "Charlie Munger",
    topic: "Compounding",
  },
  {
    id: "cmp-02",
    text: "Good investing is not about earning the highest returns, because the highest returns tend to be one-off hits that can't be repeated. It's about earning pretty good returns that you can stick with for the longest period of time.",
    author: "Morgan Housel",
    topic: "Compounding",
  },
  {
    id: "cmp-03",
    text: "Play long-term games with long-term people. All the returns in life, whether in wealth, relationships, or knowledge, come from compound interest.",
    author: "Naval Ravikant",
    topic: "Compounding",
  },
  {
    id: "cmp-04",
    text: "Time is the friend of the wonderful company, the enemy of the mediocre.",
    author: "Warren Buffett",
    topic: "Compounding",
  },
  {
    id: "cmp-05",
    text: "The big money is not in the buying and the selling, but in the waiting.",
    author: "Charlie Munger",
    topic: "Compounding",
  },
  {
    id: "cmp-06",
    text: "Someone's sitting in the shade today because someone planted a tree a long time ago.",
    author: "Warren Buffett",
    topic: "Compounding",
  },
  {
    id: "cmp-07",
    text: "Small, disciplined deposits made consistently over decades quietly outgrow dramatic late starts.",
    author: "Artha Principle",
    topic: "Compounding",
  },
  {
    id: "cmp-08",
    text: "Money makes money. And the money that makes money, makes money.",
    author: "Benjamin Franklin",
    topic: "Compounding",
  },
  {
    id: "cmp-09",
    text: "Wealth grows the way a forest grows: slowly enough that impatience misses it, steadily enough that patience cannot.",
    author: "Artha Principle",
    topic: "Compounding",
  },
  {
    id: "cmp-10",
    text: "The magic of compounding returns is easily overwhelmed by the tyranny of compounding costs.",
    author: "Jack Bogle",
    topic: "Compounding",
  },
  {
    id: "cmp-11",
    text: "The most powerful force in finance is boring consistency paired with decades of uninterrupted time.",
    author: "Artha Principle",
    topic: "Compounding",
  },
  {
    id: "cmp-12",
    text: "Every great fortune begins with the modest discipline of letting today's surplus work tomorrow.",
    author: "Chanakya · Arthashastra",
    topic: "Compounding",
  },
  {
    id: "cmp-13",
    text: "Waiting helps you as an investor and a lot of people just can't stand to wait.",
    author: "Charlie Munger",
    topic: "Compounding",
  },

  // Spending (13)
  {
    id: "spd-01",
    text: "Do not save what is left after spending, but spend what is left after saving.",
    author: "Warren Buffett",
    topic: "Spending",
  },
  {
    id: "spd-02",
    text: "Beware of little expenses; a small leak will sink a great ship.",
    author: "Benjamin Franklin",
    topic: "Spending",
  },
  {
    id: "spd-03",
    text: "Spend extravagantly on the things you love, and cut costs mercilessly on the things you don't.",
    author: "Ramit Sethi",
    topic: "Spending",
  },
  {
    id: "spd-04",
    text: "Spending money to show people how much money you have is the fastest way to have less money.",
    author: "Morgan Housel",
    topic: "Spending",
  },
  {
    id: "spd-05",
    text: "If you buy things you do not need, soon you will have to sell things you need.",
    author: "Warren Buffett",
    topic: "Spending",
  },
  {
    id: "spd-06",
    text: "It is not the man who has too little, but the man who craves more, that is poor.",
    author: "Seneca",
    topic: "Spending",
  },
  {
    id: "spd-07",
    text: "A budget is not a cage around your life; it is permission to spend guilt-free on what truly matters.",
    author: "Artha Principle",
    topic: "Spending",
  },
  {
    id: "spd-08",
    text: "Before any big purchase, ask whether you are buying utility, peace, or applause.",
    author: "Artha Principle",
    topic: "Spending",
  },
  {
    id: "spd-09",
    text: "He who spends beyond his revenue slowly trades his future freedom for today's convenience.",
    author: "Chanakya · Arthashastra",
    topic: "Spending",
  },
  {
    id: "spd-10",
    text: "Price is what you pay. Value is what you get.",
    author: "Warren Buffett",
    topic: "Spending",
  },
  {
    id: "spd-11",
    text: "Track where every rupee drifts and your priorities reveal themselves without judgment.",
    author: "Artha Principle",
    topic: "Spending",
  },
  {
    id: "spd-12",
    text: "Savings can be created by spending less. You can spend less if you desire less.",
    author: "Morgan Housel",
    topic: "Spending",
  },
  {
    id: "spd-13",
    text: "Moderation in daily outlay protects the treasury when leaner seasons arrive.",
    author: "Chanakya · Arthashastra",
    topic: "Spending",
  },

  // Investing (14)
  {
    id: "inv-01",
    text: "The stock market is a device for transferring money from the impatient to the patient.",
    author: "Warren Buffett",
    topic: "Investing",
  },
  {
    id: "inv-02",
    text: "Don't look for the needle in the haystack. Just buy the haystack.",
    author: "Jack Bogle",
    topic: "Investing",
  },
  {
    id: "inv-03",
    text: "The essence of investment management is the management of risks, not the management of returns.",
    author: "Benjamin Graham",
    topic: "Investing",
  },
  {
    id: "inv-04",
    text: "Know what you own, and know why you own it.",
    author: "Peter Lynch",
    topic: "Investing",
  },
  {
    id: "inv-05",
    text: "In the short run, the market is a voting machine, but in the long run, it is a weighing machine.",
    author: "Benjamin Graham",
    topic: "Investing",
  },
  {
    id: "inv-06",
    text: "Investing should be more like watching paint dry or watching grass grow. If you want excitement, take a tiny stake and go to a casino.",
    author: "Paul Samuelson",
    topic: "Investing",
  },
  {
    id: "inv-07",
    text: "You can't predict. You can prepare.",
    author: "Howard Marks",
    topic: "Investing",
  },
  {
    id: "inv-08",
    text: "In investing, you get what you don't pay for. Lower costs are the surest edge.",
    author: "Jack Bogle",
    topic: "Investing",
  },
  {
    id: "inv-09",
    text: "Time in the market beats timing the market.",
    author: "Ken Fisher",
    topic: "Investing",
  },
  {
    id: "inv-10",
    text: "Far more money has been lost by investors trying to anticipate corrections than has been lost in the corrections themselves.",
    author: "Peter Lynch",
    topic: "Investing",
  },
  {
    id: "inv-11",
    text: "Invert, always invert: ask how an investment could permanently fail before asking how high it might rise.",
    author: "Charlie Munger",
    topic: "Investing",
  },
  {
    id: "inv-12",
    text: "The individual investor should act consistently as an investor and not as a speculator.",
    author: "Benjamin Graham",
    topic: "Investing",
  },
  {
    id: "inv-13",
    text: "The four most dangerous words in investing are: 'This time it's different.'",
    author: "John Templeton",
    topic: "Investing",
  },
  {
    id: "inv-14",
    text: "Just keep buying. Consistency turns market noise into long-term ownership.",
    author: "Nick Maggiulli",
    topic: "Investing",
  },

  // Risk (13)
  {
    id: "rsk-01",
    text: "Risk means more things can happen than will happen.",
    author: "Elroy Dimson",
    topic: "Risk",
  },
  {
    id: "rsk-02",
    text: "The most important part of every plan is planning on your plan not going according to plan.",
    author: "Morgan Housel",
    topic: "Risk",
  },
  {
    id: "rsk-03",
    text: "Rule No. 1: Never lose money. Rule No. 2: Never forget Rule No. 1.",
    author: "Warren Buffett",
    topic: "Risk",
  },
  {
    id: "rsk-04",
    text: "Confronted with a challenge to distill the secret of sound investment into three words: Margin of Safety.",
    author: "Benjamin Graham",
    topic: "Risk",
  },
  {
    id: "rsk-05",
    text: "Don't cross a river if it is four feet deep on average.",
    author: "Nassim Nicholas Taleb",
    topic: "Risk",
  },
  {
    id: "rsk-06",
    text: "To finish first, you must first finish. Survival is the prerequisite for compounding.",
    author: "Rick Guerin",
    topic: "Risk",
  },
  {
    id: "rsk-07",
    text: "Never test the depth of a river with both feet.",
    author: "Warren Buffett",
    topic: "Risk",
  },
  {
    id: "rsk-08",
    text: "Risk is what's left over when you think you've thought of everything.",
    author: "Carl Richards",
    topic: "Risk",
  },
  {
    id: "rsk-09",
    text: "Diversifying well is the most important thing you need to do to invest well.",
    author: "Ray Dalio",
    topic: "Risk",
  },
  {
    id: "rsk-10",
    text: "A prudent treasury always keeps reserves for calamities that have not yet announced themselves.",
    author: "Chanakya · Arthashastra",
    topic: "Risk",
  },
  {
    id: "rsk-11",
    text: "Only when the tide goes out do you discover who's been swimming naked.",
    author: "Warren Buffett",
    topic: "Risk",
  },
  {
    id: "rsk-12",
    text: "Avoid ruin above all else; an extraordinary return multiplied by zero is still zero.",
    author: "Nassim Nicholas Taleb",
    topic: "Risk",
  },
  {
    id: "rsk-13",
    text: "Good risk control feels boring in bull markets and priceless in downturns.",
    author: "Howard Marks",
    topic: "Risk",
  },

  // Debt (11)
  {
    id: "dbt-01",
    text: "Interest works around the clock: either it works for you, or it works against you.",
    author: "Artha Principle",
    topic: "Debt",
  },
  {
    id: "dbt-02",
    text: "Debt is borrowing from your future self at a discount, expecting them to carry the bill.",
    author: "Artha Principle",
    topic: "Debt",
  },
  {
    id: "dbt-03",
    text: "My partner and I have seen a lot of smart people fail because of liquor, ladies, and leverage.",
    author: "Charlie Munger",
    topic: "Debt",
  },
  {
    id: "dbt-04",
    text: "If you're smart, you don't need leverage; if you're foolish, leverage will ruin you.",
    author: "Warren Buffett",
    topic: "Debt",
  },
  {
    id: "dbt-05",
    text: "An unpaid debt quietly multiplies even while you sleep, eroding peace before it erodes capital.",
    author: "Chanakya · Arthashastra",
    topic: "Debt",
  },
  {
    id: "dbt-06",
    text: "Rather go to bed without dinner than to rise in debt.",
    author: "Benjamin Franklin",
    topic: "Debt",
  },
  {
    id: "dbt-07",
    text: "Zero high-interest debt is a guaranteed, tax-free return that no market downturn can take away.",
    author: "Artha Principle",
    topic: "Debt",
  },
  {
    id: "dbt-08",
    text: "Pay every credit statement in full; rewards only count when interest stays at zero.",
    author: "Artha Principle",
    topic: "Debt",
  },
  {
    id: "dbt-09",
    text: "The borrower is servant to the lender; freedom begins the day your income answers only to you.",
    author: "Artha Principle",
    topic: "Debt",
  },
  {
    id: "dbt-10",
    text: "Fixed EMIs shrink your margin of safety; keep obligations light enough to endure a surprise year.",
    author: "Artha Principle",
    topic: "Debt",
  },
  {
    id: "dbt-11",
    text: "Clearing a lingering obligation is the quietest raise you can ever give yourself.",
    author: "Artha Principle",
    topic: "Debt",
  },

  // Psychology (13)
  {
    id: "psy-01",
    text: "Doing well with money has a little to do with how smart you are and a lot to do with how you behave.",
    author: "Morgan Housel",
    topic: "Psychology",
  },
  {
    id: "psy-02",
    text: "The investor's chief problem—and even his worst enemy—is likely to be himself.",
    author: "Benjamin Graham",
    topic: "Psychology",
  },
  {
    id: "psy-03",
    text: "Be fearful when others are greedy, and greedy when others are fearful.",
    author: "Warren Buffett",
    topic: "Psychology",
  },
  {
    id: "psy-04",
    text: "The hardest financial skill is getting the goalpost to stop moving.",
    author: "Morgan Housel",
    topic: "Psychology",
  },
  {
    id: "psy-05",
    text: "We don't have to be smarter than the rest. We have to be more disciplined than the rest.",
    author: "Warren Buffett",
    topic: "Psychology",
  },
  {
    id: "psy-06",
    text: "Mimicking the herd invites regression to the mean.",
    author: "Charlie Munger",
    topic: "Psychology",
  },
  {
    id: "psy-07",
    text: "You can't do the same things others do and expect to outperform.",
    author: "Howard Marks",
    topic: "Psychology",
  },
  {
    id: "psy-08",
    text: "A quiet mind reads the ledger more accurately than an anxious one.",
    author: "Chanakya · Arthashastra",
    topic: "Psychology",
  },
  {
    id: "psy-09",
    text: "Envy is the only deadly sin that offers zero enjoyment while draining your balance sheet.",
    author: "Charlie Munger",
    topic: "Psychology",
  },
  {
    id: "psy-10",
    text: "Nothing is so difficult as not deceiving oneself when a price rises faster than logic.",
    author: "Artha Principle",
    topic: "Psychology",
  },
  {
    id: "psy-11",
    text: "Emotional calm is an asset class that never appears on a brokerage statement.",
    author: "Artha Principle",
    topic: "Psychology",
  },
  {
    id: "psy-12",
    text: "Your worst decisions usually happen when you mistake urgency for importance.",
    author: "Artha Principle",
    topic: "Psychology",
  },
  {
    id: "psy-13",
    text: "Know when you have enough. Enough is never too little, yet comparison makes it feel empty.",
    author: "Morgan Housel",
    topic: "Psychology",
  },

  // Wealth (13)
  {
    id: "wlt-01",
    text: "Wealth is what you don't see.",
    author: "Morgan Housel",
    topic: "Wealth",
  },
  {
    id: "wlt-02",
    text: "Seek wealth, not money or status. Wealth is having assets that earn while you sleep.",
    author: "Naval Ravikant",
    topic: "Wealth",
  },
  {
    id: "wlt-03",
    text: "The highest form of wealth is the ability to wake up every morning and say, 'I can do whatever I want today.'",
    author: "Morgan Housel",
    topic: "Wealth",
  },
  {
    id: "wlt-04",
    text: "Wealth consists not in having great possessions, but in having few wants.",
    author: "Epictetus",
    topic: "Wealth",
  },
  {
    id: "wlt-05",
    text: "The root of happiness is dharma; the root of dharma is artha—lawful, steady prosperity.",
    author: "Chanakya · Arthashastra",
    topic: "Wealth",
  },
  {
    id: "wlt-06",
    text: "You won't get rich renting out your time. You must own equity to gain financial freedom.",
    author: "Naval Ravikant",
    topic: "Wealth",
  },
  {
    id: "wlt-07",
    text: "True prosperity is measured in calm mornings and options, not in digits alone.",
    author: "Artha Principle",
    topic: "Wealth",
  },
  {
    id: "wlt-08",
    text: "An investment in knowledge pays the best interest.",
    author: "Benjamin Franklin",
    topic: "Wealth",
  },
  {
    id: "wlt-09",
    text: "A part of all you earn is yours to keep.",
    author: "George S. Clason",
    topic: "Wealth",
  },
  {
    id: "wlt-10",
    text: "Protect your capital first, grow it steadily second, and enjoy it intentionally third.",
    author: "Artha Principle",
    topic: "Wealth",
  },
  {
    id: "wlt-11",
    text: "Financial independence is not about luxury; it is about reclaiming sovereignty over your calendar.",
    author: "Artha Principle",
    topic: "Wealth",
  },
  {
    id: "wlt-12",
    text: "Steady surplus builds resilience; resilience compounds into quiet freedom.",
    author: "Artha Principle",
    topic: "Wealth",
  },
  {
    id: "wlt-13",
    text: "Guard your reputation and your savings with the same patience; both take years to earn and moments to lose.",
    author: "Warren Buffett",
    topic: "Wealth",
  },
];
