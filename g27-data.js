// ── g27-data.js — Pure data constants ─────────────────────────
// Load this FIRST before g27-logic.js and g27-render.js

// IIT Madras tentative CS timetable. All starts are in IST.
const examSessions={
 CS1:'2027-02-06T09:30:00+05:30',
 CS2:'2027-02-06T14:30:00+05:30',
 CS3:'2027-02-07T09:30:00+05:30'
};

const QUOTES=["Cognizant is the cost. GATE is the exit. Keep showing up.","You don't need to escape your life in one leap. Build the exit one honest study session at a time.","The last four months don't get to vote on the next four.","You don't owe yourself a perfect comeback. You owe yourself the next honest session.","A village in Telangana is where your story starts—not where your limits are set.","Your job can pay today's bills without defining tomorrow's ceiling.","You want stability first and freedom after. Build the foundation that gives you both choices.","A PSU is a target, not your whole identity. Earn the stability; keep the freedom to choose what's next.","Don't wait to feel ready. Open the book, solve one question, and let momentum catch up.","One OS lecture understood is worth more than five lectures you only watched.","C and OS can move together. Confusion is part of learning, not proof you can't do it.","You don't need a perfect day. You need a day with one real win.","The plan is allowed to change. The promise to return is what matters.","Your future is built by the version of you that comes back after falling behind.","A slow session still counts when you stay, think, and understand.","Don't measure today's effort against someone else's highlight reel. Measure it against yesterday's avoidance.","You can be tired after work and still protect one small piece of your future.","The shift ends. Your bigger story doesn't have to end there.","You are not behind forever. You are at the point where the next decision matters.","A difficult topic is a problem to break down, not a verdict on your ability.","Study for the score. Build the skill. Keep the life you want in view.","Responsibility can be your reason to build—not a reason to give up on yourself.","Don't turn one missed day into an identity. Reset, then continue.","A solved PYQ is proof you can turn confusion into something concrete.","The goal isn't to look disciplined. It's to quietly become someone who follows through.","You can want a safe job and a bigger life. Those goals don't cancel each other out.","You don't need to solve your whole future tonight. Finish the next useful thing.","Let the timer run. Let the phone wait. Give this hour a real chance.","When motivation goes quiet, make the next step smaller—not the goal smaller.","Your preparation doesn't need drama. It needs honest repetition.","You are allowed to start again without punishing yourself for the pause.","Build evidence, not anxiety: one concept, one question, one session at a time.","Some days the win is a mock score. Some days it's simply opening the book. Both can move you forward.","Don't confuse being busy with moving forward. Finish something that matters.","Your village is part of your story, not the boundary of your ambition.","You don't have to choose your entire life today. Build enough options to choose later.","A bad test is feedback, not prophecy. Find the gap and work on it.","Protect your mornings for the future you keep saying you want.","The next chapter won't be written by regret about the pause. It'll be written by what you do next.","Be patient with the learner. Be serious about the work.","A little progress you repeat beats a heroic plan you abandon.","You can be uncertain about the destination and still take the right next step.","Make the hours count—not because you're running out of time, but because your life is worth the effort.","The point isn't to prove you're unstoppable. It's to learn how to keep going when you're not.","Keep the ambition big and today's task small enough to finish.","One focused session won't change everything. A chain of them can change your options.","You are building more than exam knowledge: you're building proof that you can trust yourself.","Rest when you need to. Return when you're ready. Don't turn a pause into a permanent exit.","Let the result speak later. Let the work happen now.","This is your life, not a race to impress people. Build a future that actually feels like yours."];

const REV_DAYS=[3,7,14]; // accelerated: 3-day, 1-week, 2-week cycles for 5-month sprint

const REV_SUBJECTS_LIST=[
  {id:'cp',name:'C Programming'},
  {id:'cd',name:'Compiler Design'},
  {id:'va',name:'Verbal Aptitude'},
  {id:'dsa',name:'Data Structures'},
  {id:'dbms',name:'Database Management Systems'},
  {id:'dl',name:'Digital Logic'},
  {id:'algo',name:'Algorithms'},
  {id:'coa',name:'Computer Organisation & Architecture'},
  {id:'toc',name:'Theory of Computation'},
  {id:'cn',name:'Computer Networks'},
  {id:'os',name:'Operating Systems'},
  {id:'dm',name:'Discrete Mathematics'},
  {id:'maths',name:'Engineering Mathematics'},
  {id:'apt1',name:'General Aptitude'},
];

const PHASES=[
  {id:"p1",name:"Phase 1 — DSA + Digital Logic + DBMS",period:"Feb 23 – May 29, 2026",start:new Date("2026-02-23"),end:new Date("2026-05-29"),subjects:[
    {id:"dsa",name:"Data Structure & Programming",topics:[{n:"Arrays"},{n:"Stack"},{n:"Queue"},{n:"Trees"},{n:"Linked List"},{n:"Graph & Hashing"}],tests:[]},
    {id:"dl",name:"Digital Logic",topics:[{n:"Logic Gates & Boolean Algebra"},{n:"K-Maps"},{n:"Combinational Circuits"},{n:"Multiplexers & Decoders"},{n:"Sequential Circuits & Flip Flops"},{n:"Counters & Registers"},{n:"ADC/DAC"}],tests:[]},
    {id:"dbms",name:"DBMS",topics:[{n:"ER Model & Relational Model"},{n:"Relational Algebra"},{n:"SQL Queries"},{n:"Normalization (1NF–BCNF)"},{n:"Indexing & B-Trees"},{n:"Transactions & ACID"},{n:"Concurrency Control"},{n:"Recovery Techniques"}],tests:[]},
    {id:"apt1",name:"General Aptitude",topics:[{n:"Numerical Ability"},{n:"Data Interpretation"},{n:"Analytical Reasoning"},{n:"Verbal Ability"},{n:"Sentence Completion"},{n:"Reading Comprehension"}],tests:[]},
  ]},
  {id:"p2",name:"Phase 2 — Algorithms + COA + TOC",period:"May 25 – Jul 19, 2026",start:new Date("2026-05-25"),end:new Date("2026-07-19"),subjects:[
    {id:"algo",name:"Algorithms",topics:[{n:"Asymptotic Analysis"},{n:"Sorting Algorithms"},{n:"Searching & Hashing"},{n:"Dynamic Programming"},{n:"Greedy Algorithms"},{n:"Divide & Conquer"},{n:"Graph Algorithms"},{n:"Minimum Spanning Tree"},{n:"NP Completeness"}],tests:[]},
    {id:"coa",name:"COA",topics:[{n:"Number Systems"},{n:"Boolean Algebra"},{n:"CPU Design & Datapath"},{n:"ISA"},{n:"Instruction Pipelining & Hazards"},{n:"Memory Hierarchy"},{n:"Cache Memory Mapping"},{n:"I/O Organization"}],tests:[]},
    {id:"toc",name:"Theory of Computation",topics:[{n:"Finite Automata (DFA/NFA)"},{n:"Regular Languages & Regex"},{n:"Context Free Grammar"},{n:"Pushdown Automata"},{n:"Turing Machine"},{n:"Decidability"},{n:"Complexity Classes P/NP"}],tests:[]},
    {id:"va",name:"Verbal Aptitude",topics:[{n:"Vocabulary & Word Usage"},{n:"Para Jumbles"},{n:"Critical Reasoning"},{n:"Fill in the Blanks"}],tests:[]},
  ]},
  {id:"p3",name:"Phase 3 — CN + OS + Discrete Maths + Maths",period:"Jul 20 – Sep 20, 2026",start:new Date("2026-07-20"),end:new Date("2026-09-20"),subjects:[
    {id:"cn",name:"Computer Networks",topics:[{n:"OSI & TCP/IP Model"},{n:"Data Link Layer"},{n:"Error Detection & Correction"},{n:"Network Layer & IP"},{n:"Routing Algorithms"},{n:"Transport Layer TCP/UDP"},{n:"Flow & Congestion Control"},{n:"Application Layer"}],tests:[]},
    {id:"os",name:"Operating Systems",topics:[{n:"Process Management"},{n:"CPU Scheduling"},{n:"Synchronization & Semaphores"},{n:"Deadlocks"},{n:"Memory Management"},{n:"Virtual Memory & Paging"},{n:"Page Replacement"},{n:"File Systems & I/O"}],tests:[]},
    {id:"dm",name:"Discrete Mathematics",topics:[{n:"Set Theory & Relations"},{n:"Propositional Logic"},{n:"Predicate Logic"},{n:"Graph Theory"},{n:"Combinatorics & Counting"},{n:"Recurrence Relations"}],tests:[]},
    {id:"maths",name:"Engineering Mathematics",topics:[{n:"Linear Algebra — Matrices"},{n:"Linear Algebra — Eigenvalues"},{n:"Calculus — Limits & Continuity"},{n:"Calculus — Differentiation & Integration"},{n:"Calculus — Optimization"},{n:"Probability — Basic & Conditional"},{n:"Probability — Random Variables"},{n:"Statistics — Distributions"}],tests:[]},
  ]},
  {id:"p4",name:"Phase 4 — Compiler Design + C Programming",period:"Sep 21 – Oct 20, 2026",start:new Date("2026-09-21"),end:new Date("2026-10-20"),subjects:[
    {id:"cd",name:"Compiler Design",topics:[{n:"Lexical Analysis"},{n:"Top-Down Parsing"},{n:"Bottom-Up Parsing"},{n:"Semantic Analysis"},{n:"Intermediate Code"},{n:"Code Optimization"},{n:"Code Generation"}],tests:[]},
    {id:"cp",name:"C Programming",topics:[{n:"Pointers & Memory"},{n:"Arrays & Strings"},{n:"Functions & Recursion"},{n:"Structures & Unions"},{n:"File I/O"},{n:"Dynamic Memory"}],tests:[]},
  ]},
  {id:"p5",name:"Phase 5 — Full Revision",period:"Oct 21 – Nov 30, 2026",start:new Date("2026-10-21"),end:new Date("2026-11-30"),subjects:[
    {id:"rev",name:"Revision Checklist",topics:[
      {n:"Revise DSA + Algorithms"},{n:"Revise OS + DBMS"},{n:"Revise CN + TOC"},
      {n:"Revise COA + Digital Logic"},{n:"Revise Engg Maths + Discrete Maths"},{n:"Revise Compiler Design + C"},
      {n:"Subject PYQ test — DSA + Algo"},{n:"Subject PYQ test — OS + DBMS"},
      {n:"Subject PYQ test — CN + TOC + COA"},{n:"Subject PYQ test — Maths + DM + DL"},
      {n:"Mock Test 1 (Phase 5)"},{n:"Mock Test 2 (Phase 5)"},
      {n:"Weak area deep dive — Top 3 subjects"},{n:"20 PYQs daily — GATE Overflow"},
    ],tests:[]},
  ]},
  {id:"p6",name:"Phase 6 — Final Preparation",period:"Dec 1, 2026 – Feb 7, 2027",start:new Date("2026-12-01"),end:new Date("2027-02-07"),subjects:[
    {id:"mock",name:"Full Mock Tests",topics:[
      {n:"Mock 1"},{n:"Mock 2"},{n:"Mock 3"},{n:"Mock 4"},{n:"Mock 5"},
      {n:"Mock 6"},{n:"Mock 7"},{n:"Mock 8"},{n:"Mock 9"},{n:"Mock 10"},
      {n:"Mock 11"},{n:"Mock 12"},{n:"Mock 13"},{n:"Mock 14"},{n:"Mock 15"},
    ],tests:[]},
    {id:"pyq",name:"Previous Year Papers",topics:[
      {n:"GATE CS 2024"},{n:"GATE CS 2023"},{n:"GATE CS 2022"},{n:"GATE CS 2021"},{n:"GATE CS 2020"},
      {n:"GATE CS 2019"},{n:"GATE CS 2018"},{n:"GATE CS 2017"},{n:"GATE CS 2016"},{n:"GATE CS 2015"},
    ],tests:[]},
  ]},
];

const CORE_TILES=[
  {id:"c1",label:"Active Recall",desc:"Attempt yesterday's topic from memory — blank paper, no notes. Then solve 5 PYQs on it.",tag:"core"},
  {id:"c2",label:"PW Class",desc:"Attend live class or watch today's recorded lecture on PW.",tag:"core"},
  {id:"c3",label:"DPP + Practice",desc:"Solve today's DPP immediately after class. Then GATE Overflow problems on same topic.",tag:"core"},
  {id:"c4",label:"Daily Log",desc:"Write what you studied and practiced today in the Notes tab.",tag:"core"},
];

const GAPS=[
  {id:"g1",level:"urgent",title:"DSA — pending lectures (Arrays/Stack/Queue/Trees/Graphs)",what:"DSA is 10–12 marks. Lectures are pending and creating a compounding backlog.",fix:"Watch on PW at 1.5x speed. Clear all pending lectures this week before Algorithms phase.",dl:"Clear by this week"},
  {id:"g2",level:"urgent",title:"Engg Maths — recorded content, don't wait for July",what:"13 marks subject. PW live starts July 20. Waiting is not an option.",fix:"Watch PW recorded Foundation of Engg Maths now — minimum 30 mins daily.",dl:"Start this week"},
  {id:"g3",level:"urgent",title:"Discrete Maths before TOC — June 8 deadline",what:"TOC starts June 8. Discrete Maths (Set Theory + Graph Theory) is a prerequisite.",fix:"Watch Discrete Maths recorded content immediately — start today.",dl:"Complete before June 8"},
  {id:"g4",level:"important",title:"DPP same-day rule — non-negotiable",what:"Lectures without same-day DPP = zero retention. This is breaking your learning loop.",fix:"Lecture → DPP → PYQs. Same day. Every day. No exceptions.",dl:"Starting today"},
  {id:"g5",level:"important",title:"PYQ practice — missing from daily routine",what:"GATE is 90% pattern recognition. Solving PYQs is the only way to build that pattern.",fix:"After every topic DPP, solve 5 GATE Overflow PYQs on the same topic.",dl:"Starting today"},
  {id:"g6",level:"important",title:"DBMS completion — finish remaining lectures",what:"DBMS has 10 more pending lectures. Phase 1 ends May 29 and DBMS is incomplete.",fix:"Complete all DBMS lectures by Monday. Then clear DPP and PYQs before Algorithms.",dl:"By Monday"},
  {id:"g7",level:"important",title:"General Aptitude — 15 marks, do not ignore",what:"15 marks is the PSU shortlist difference. Aptitude is the most neglected section.",fix:"Attend every live Aptitude class from PW. Dedicate weekends to Aptitude PYQs.",dl:"Ongoing"},
  {id:"g8",level:"plan",title:"GATE 2027 Registration",what:"Registration opens August–September 2026. Missing it = missing the exam.",fix:"Set reminder for August 1, 2026 to check gate2027.iitm.ac.in.",dl:"Aug–Sep 2026"},
  {id:"g9",level:"plan",title:"PSU Notification Tracking — BPCL age limit 25",what:"BPCL/IOCL/GAIL/HPCL notifications open March–August 2027. Age limit for BPCL is 25.",fix:"Bookmark all PSU career pages now. Check monthly from March 2027.",dl:"After GATE 2027"},
];

const RESOURCES=[
  {name:"PW Parakram 2027",desc:"Primary — live classes, DPPs, tests, PYQs",url:"https://www.pw.live"},
  {name:"GATE Overflow",desc:"All PYQs — solve every single one",url:"https://gateoverflow.in"},
  {name:"Abdul Bari",desc:"DSA and Algorithms",url:"https://www.youtube.com/@abdul_bari"},
  {name:"Gate Smashers",desc:"OS, DBMS, Compiler Design",url:"https://www.youtube.com/@GateSmashers"},
  {name:"Ravindrababu Ravula",desc:"TOC and Computer Networks",url:"https://www.youtube.com/@ravindrababuravula"},
  {name:"NPTEL",desc:"Engineering Maths supplement",url:"https://nptel.ac.in"},
  {name:"GATE 2027 Official",desc:"IIT Madras — dates, syllabus, registration",url:"https://gate2027.iitm.ac.in"},
];

const SUBJECT_WEIGHTS={os:10.8,cn:9.5,coa:9.2,dbms:8.0,cd:8.0,algo:7.0,toc:7.0,maths:13.0,dm:4.0,dsa:11.0,dl:5.0,apt1:15.0,va:4.0,rev:0,mock:0,pyq:0,cp:2.0};
