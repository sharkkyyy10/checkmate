import type { LexiconSource } from "./lexicon.ts";

/** English entries. `phrase=1.5` overrides the default weight of 1. Order inside a list does not matter. */
export const EN: LexiconSource = {
  hedge: `maybe | perhaps | possibly | i guess | i suppose | sort of | kind of | kinda | sorta | somewhat | probably |
    i think | i feel like | it seems | it seems like | might | not sure | i'm not sure | i am not sure | more or less |
    in a way | if that's ok | if that's okay | if that makes sense | no pressure | just wondering | i was wondering |
    whenever you can | at some point | a bit | a little | apparently | presumably | hopefully | roughly | ish`,
  absolute: `always | never | every time | every single time | all the time | nobody | no one | everyone | everybody |
    everything | nothing | none of you | not once | not a single time | constantly | forever | completely | totally |
    absolutely | literally always | literally never | without exception | the whole time | anything at all | ever since |
    each and every | in no way | zero effort | nonstop | the worst=1.2 | impossible`,
  blame: `you made=1.2 | you made me=1.5 | you always=1.6 | you never=1.6 | your fault=1.5 | it's your fault=1.7 |
    because of you=1.5 | you ruined=1.6 | you broke | you forgot | you didn't even=1.3 | you don't even=1.3 | you failed=1.3 |
    you lied=1.5 | you're lying=1.6 | you are lying=1.6 | you're a liar=1.8 | you don't care=1.5 | you didn't care=1.4 |
    you clearly=1.2 | you obviously=1.2 | you refuse to | you keep | you just had to=1.3 | you're being | you are being |
    you're so=1.1 | you are so=1.1 | you're impossible=1.6 | you're selfish=1.7 | you are selfish=1.7 | you're lazy=1.6 |
    you're ridiculous=1.6 | you're pathetic=2 | what is wrong with you=1.8 | what's wrong with you=1.8 | you should have |
    you should've | you let me down=1.3 | you messed up=1.3 | you screwed up=1.5 | you wasted=1.3 | you caused=1.2 |
    you did this=1.3 | shame on you=1.7 | you people=1.4 | how could you=1.4 | how dare you=1.7 | you ignored=1.2 |
    you're ignoring=1.2 | you stole=1.6 | you only think about yourself=1.7 | you only care about yourself=1.7`,
  iStatement: `i feel | i felt | i need | i'd like | i would like | i want us | i'd prefer | i would prefer | i'm worried |
    i am worried | i'm feeling | i was hurt | i'm hurt | i felt hurt | it hurt me | it matters to me | it's important to me |
    i'm frustrated | i am frustrated | i was disappointed | i'm disappointed | i'm hoping | i care about |
    for me it's | from my side | my understanding is | the way i see it | what i need is | i noticed | i'm upset |
    i was upset | i was worried | i'm anxious | i'm uncomfortable | i am uncomfortable | i felt ignored | i value`,
  apology: `sorry | i'm sorry=1.3 | i am sorry=1.3 | so sorry=1.4 | i'm really sorry=1.5 | my apologies | i apologise=1.3 |
    i apologize=1.3 | apologies | my bad | my mistake=1.2 | that was my mistake=1.4 | my fault=1.2 | that's on me=1.3 |
    that was on me=1.3 | i was wrong=1.4 | i messed up=1.3 | i screwed up=1.3 | forgive me=1.2 | i regret=1.1 |
    i shouldn't have=1.3 | i should not have=1.3 | i should have told you=1.2 | i take responsibility=1.5 |
    i own that=1.3 | pardon me | excuse the delay | i let you down=1.4 | i didn't mean to | i overreacted=1.3 |
    i was out of line=1.4 | i owe you an apology=1.5`,
  acknowledge: `i hear you=1.3 | i hear that=1.2 | i understand=1.1 | i get it | i get that | i see | i see your point=1.3 |
    i see what you mean=1.2 | that makes sense=1.2 | makes sense | you're right=1.4 | you are right=1.4 | fair point=1.2 |
    good point=1.2 | that's fair=1.3 | fair enough | i can see why=1.3 | i can see that=1.1 | i realise | i realize |
    i can imagine=1.1 | that must have been=1.2 | that must be=1.1 | you have a point=1.2 | point taken | noted |
    i didn't realise | i didn't realize | i know this is hard=1.3 | i know this matters=1.3 | i know it matters=1.3 |
    understandable | that sounds hard=1.3 | that sounds frustrating=1.3 | i appreciate that | got it | understood`,
  gratitude: `thank you=1.2 | thanks | thanks so much=1.3 | thank you so much=1.4 | many thanks | much appreciated |
    i appreciate it=1.2 | i appreciate you=1.4 | i appreciate your=1.2 | i really appreciate=1.3 | i'm grateful=1.4 |
    i am grateful=1.4 | grateful | thanks for telling me=1.3 | thanks for letting me know | thanks for your patience=1.2 |
    thanks for understanding=1.2 | thanks for the quick reply | thanks for getting back | thank you for getting back |
    thank you for your | thanks for your | cheers | thx | ty | that means a lot=1.4 | it means a lot=1.4 |
    you've been helpful=1.2 | that helps | that's kind of you=1.3 | that was kind=1.2`,
  demand: `you must=1.3 | you have to=1.2 | you need to=1.1 | you had better=1.3 | you'd better=1.3 | do it | just do it=1.3 |
    send me | send it | give me | give it back=1.2 | pay me=1.2 | pay up=1.4 | fix it | fix this | answer me=1.3 |
    call me | tell me | explain yourself=1.5 | stop it=1.2 | stop doing | stop ignoring=1.3 | listen to me=1.3 | get it done=1.2 |
    make sure you | i demand=1.5 | i expect you to=1.2 | i insist=1.2 | do as i say=1.7 | hurry up=1.3 | leave me alone=1.3 |
    shut up=2 | get over here=1.4 | sort it out=1.2 | reply to me | respond to me | show me | you will do`,
  question: `could you | could you tell me | can you tell me | can you | would you | will you | do you | did you | are you | is it | what if | what about | how about |
    why | why not | how come | how much | how many | when can | when will | when would | where is | what happened |
    what do you | what would | what would you need to | what do you need to | which one | who | would it be possible | is there a way | do we | can we | could we | shall we |
    may i ask | any idea | any update | any news | what's going on | what exactly`,
  ultimatum: `or else=1.6 | this is your last chance=1.7 | last warning=1.6 | final warning=1.6 | if you don't=1.2 |
    if you do not=1.2 | unless you=1.2 | otherwise i will=1.4 | otherwise i'll=1.4 | take it or leave it=1.6 |
    it's me or=1.6 | we're done=1.5 | we are done=1.5 | i'm done=1.4 | i am done=1.4 | it's over=1.5 | don't bother coming=1.5 |
    you'll regret=1.8 | you will regret=1.8 | you'll be sorry=1.7 | see you in court=1.6 | i'll see you in court=1.7 |
    i'll sue=1.6 | i will sue=1.6 | my lawyer=1.2 | my final offer=1.3 | non negotiable=1.2 | end of discussion=1.5 |
    or i'm leaving=1.5 | or i leave=1.5 | or i walk=1.4 | or we're through=1.6 | do it or=1.5 | one more time and=1.5`,
  sarcasm: `yeah right=1.4 | oh great | oh sure=1.2 | sure thing buddy=1.4 | nice one | good for you=1.2 | how nice for you=1.5 |
    how convenient=1.5 | what a surprise=1.4 | big surprise=1.4 | shocker=1.3 | well done you=1.4 | thanks a lot | thanks for nothing=1.8 |
    as usual=1.2 | as if=1.1 | of course you did=1.5 | of course you do=1.5 | of course you are=1.4 | oh please=1.4 | spare me=1.5 |
    whatever=1.2 | wow just wow=1.4 | must be nice=1.3 | congratulations i guess=1.4 | genius=1.1 | give me a break=1.4 |
    if you say so=1.2 | sure whatever=1.4 | oh wow | cry me a river=1.8 | slow clap=1.4`,
  minimise: `calm down=1.4 | relax=1.1 | chill out=1.2 | it's not a big deal=1.3 | not a big deal=1.2 | it's nothing |
    you're overreacting=1.6 | you are overreacting=1.6 | you're too sensitive=1.7 | you are too sensitive=1.7 | so sensitive=1.4 |
    it was just a joke=1.4 | just a joke=1.3 | just kidding | can't you take a joke=1.6 | get over it=1.6 | let it go |
    just move on=1.2 | it's only money=1.2 | it's not that bad=1.2 | it could be worse=1.1 | other people have it worse=1.5 | big deal=1.1 |
    you're making a scene=1.5 | making a fuss=1.3 | drama queen=1.7 | so dramatic=1.5 | stop being dramatic=1.6 |
    don't be silly=1.2 | don't be dramatic=1.5 | lighten up=1.3 | it's no big deal=1.2 | who cares=1.4 | so what=1.2`,
  guilt: `after everything i did=1.7 | after everything i've done=1.7 | after all i've done=1.7 | after all i did=1.7 |
    i gave you everything=1.6 | i sacrificed=1.3 | if you loved me=1.8 | if you really loved me=1.8 | if you cared=1.5 |
    if you really cared=1.6 | if you were a real friend=1.7 | a real friend would=1.6 | a good friend would=1.5 |
    a good daughter would=1.6 | a good son would=1.6 | i guess i don't matter=1.6 | i guess i'm just=1.3 | you owe me=1.4 |
    you owe it to me=1.5 | don't worry about me i'll=1.3 | i'll just suffer=1.6 | look what you've done to me=1.7 |
    i can't believe you'd do this to me=1.6 | i thought you were different=1.4 | i thought we were friends=1.4 |
    you're breaking my heart=1.5 | you'll be the death of me=1.6 | and this is how you repay me=1.8 | this is how you repay me=1.8 |
    this is the thanks i get=1.7 | i do everything for you=1.6 | nobody cares about me=1.4 | i'm always the one who=1.4 |
    you've made me ill=1.6`,
  gaslight: `that never happened=1.7 | that didn't happen=1.4 | it never happened=1.6 | i never said that=1.4 | you're imagining=1.7 |
    you are imagining=1.7 | you're imagining things=1.8 | you imagined it=1.7 | you're crazy=1.8 | you are crazy=1.8 |
    you're insane=1.8 | you're paranoid=1.8 | you're being paranoid=1.8 | you're making things up=1.7 | you made that up=1.7 |
    you're making this up=1.7 | it's all in your head=1.8 | that's all in your head=1.8 | you're remembering it wrong=1.7 |
    you remember it wrong=1.7 | your memory is bad=1.6 | you're confused=1.4 | you must be confused=1.6 | you're losing it=1.7 |
    you need help=1.3 | everyone thinks you're=1.6 | everyone agrees with me=1.5 | nobody else has a problem=1.5 |
    no one else would put up=1.6 | you're twisting my words=1.4 | you twist everything=1.6 | stop making things up=1.6 |
    you know that's not true=1.3 | you always misremember=1.7`,
  pressure: `right now=1.3 | right this second=1.6 | immediately=1.2 | asap=1.1 | last chance=1.5 | now or never=1.6 | hurry | urgent |
    urgently | before it's too late=1.4 | time is running out=1.4 | the clock is ticking=1.5 | i need an answer now=1.6 |
    answer now=1.6 | decide now=1.6 | decide today=1.4 | you have until=1.2 | don't make me wait=1.5 | don't make me=1.4 |
    i won't ask again=1.6 | i'm not asking again=1.6 | no more excuses=1.5 | everyone is waiting for you=1.4 |
    everyone else said yes=1.5 | everyone else has agreed=1.5 | what's taking so long=1.3 | why aren't you answering=1.4 |
    hello are you there=1.1 | this second=1.3 | without delay=1.1 | don't think about it=1.4 | just say yes=1.5`,
  specific: `monday | tuesday | wednesday | thursday | friday | saturday | sunday | january | february | march | april | june | july |
    august | september | october | november | december | tomorrow | tonight | next week=0.7 | this week=0.7 | by the end of the month |
    by the end of the week | invoice | receipt | order number=1.3 | tracking number=1.2 | reference number=1.2 | contract | lease |
    clause | in writing | bank transfer | email | attached | photo | photos | screenshot | inventory | per month | per week |
    per hour | percent | for example | specifically | the deposit | the refund`,
  agree: `yes | yeah | yep | sure | ok | okay | deal=1.3 | agreed=1.4 | i agree=1.4 | sounds good=1.3 | works for me=1.4 | that works=1.4 |
    let's do it=1.4 | let's do that=1.4 | no problem | of course | absolutely yes | perfect | great idea=1.2 | happy to=1.2 |
    count me in=1.4 | done deal=1.5 | i accept=1.5 | i'm in=1.2 | go ahead | consider it done=1.4 | fine by me=1.2 |
    good idea=1.2 | will do=1.2 | i'll do it=1.3 | i'll send it=1.3 | i'll take care of it=1.3 | you got it`,
  refuse: `no | nope | no way=1.4 | not happening=1.5 | i can't | i can't do it | i cannot | i won't=1.2 | i will not=1.2 | i refuse=1.5 | not possible |
    that's not possible=1.1 | i'm not able to | i am not able to | i don't want to | i'd rather not | i would rather not |
    not going to happen=1.5 | forget it=1.4 | absolutely not=1.6 | not interested=1.2 | i disagree=1.2 | i don't agree=1.2 |
    that's not fair=1.2 | that doesn't work for me | doesn't work for me | i have to say no=1.2 | i have to decline=1.2 |
    i'll have to pass | i'll pass | not this time | count me out=1.2 | out of the question=1.5 | no thanks | no thank you`,
  stall: `later | not now | we'll see=1.2 | i'll think about it=1.2 | let me think | i'll get back to you=1.2 | i will get back to you=1.2 |
    i'm busy=1.1 | i am busy=1.1 | too busy | i'll let you know | let me check | i need to check | i'll look into it |
    we're looking into it | give me some time | some other time | another time | can we talk later | remind me |
    i haven't had time | i forgot | it depends | hard to say | i don't know | i dont know yet | not yet | soon | eventually |
    when i get a chance | one of these days | in due course | still waiting on`,
  deflect: `that's not the point=1.3 | not my problem=1.6 | not my fault=1.3 | not my responsibility=1.4 | not my job=1.3 | it wasn't me=1.3 |
    what about you=1.3 | what about when you=1.5 | you did the same=1.4 | you do it too=1.4 | it's company policy=1.2 |
    that's our policy=1.2 | our policy | per our policy | talk to someone else | ask someone else | that's not what i said=1.1 |
    i don't see the problem=1.2 | that's irrelevant=1.3 | anyway | by the way | why are you bringing this up=1.4 |
    why bring this up=1.4 | here we go again=1.5 | not this again=1.5 | don't start=1.4 | normal wear=1.1 | everyone does it=1.2 |
    it was like that | nothing i can do=1.3 | nothing we can do=1.3 | out of my hands=1.3`,
  offer: `how about i | what if we=1.2 | what if i=1.1 | i can offer=1.3 | i could offer=1.3 | i can do=1.1 | i could do | i propose=1.3 |
    i suggest=1.2 | my suggestion=1.2 | let's meet | let's agree on=1.2 | let's try=1.1 | let's talk | shall we say=1.2 | instead i can=1.2 |
    instead we could=1.2 | alternatively=1.2 | one option=1.2 | another option=1.2 | meet halfway=1.4 | meet in the middle=1.4 |
    split the difference=1.4 | split it=1.2 | a compromise=1.3 | here's what i propose=1.4 | here is what i propose=1.4 |
    would it work if=1.2 | would that work=1.1 | next step=1.2 | the next step=1.2 | i'm willing to=1.2 | as a first step=1.2`,
  warmth: `i love you=1.3 | love you | i miss you=1.2 | take care | hope you're well | hope you are well | hope you're ok | no worries |
    no hard feelings=1.2 | i'm glad=1.1 | glad to hear | good to hear | looking forward | i care about you=1.3 | you matter to me=1.4 |
    our friendship=1.1 | you're a good friend=1.3 | i'm here for you=1.3 | i'm on your side=1.4 | we're on the same team=1.4 |
    we'll figure it out=1.3 | we can fix this=1.2 | together | dear | kind regards | best wishes | warmly | have a nice day |
    have a good one | take your time=1.1 | it was lovely | i enjoyed`,
};
