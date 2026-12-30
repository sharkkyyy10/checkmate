import type { Tactic } from "./manipulation.ts";
import type { Lang } from "./types.ts";

type Rule = readonly [Tactic, RegExp];
const FAMILY = "mother|mom|mum|father|dad|parents|sister|brother|grandmother|grandma|kids|children|family";
const DO_IT = "sign|pay|agree|answer|reply|decide|choose|send|say yes|accept|confirm|come|do it";

/** Turns of phrase, matched on folded text (lower case, no accents) that keeps every character position. */
export const PHRASINGS: Readonly<Record<Lang, readonly Rule[]>> = {
  en: [
    [
      "guilt",
      /\b(?:a|any) (?:real|true|good|decent|loving) (?:friend|mother|father|parent|partner|husband|wife|son|daughter|brother|sister|person) (?:would|wouldn't|doesn't)\b/g,
    ],
    ["guilt", /\bif you (?:really |truly |actually |even )?(?:loved|cared|respected|valued|appreciated)\b/g],
    [
      "guilt",
      /\bif (?:i|we|this|our \w+) (?:really |ever |actually )?(?:meant|mattered) (?:anything|something|a thing|at all|to you)\b/g,
    ],
    [
      "guilt",
      /\bafter (?:everything|all) (?:that )?(?:i|we)(?:'ve| have)? (?:did|done|given|gave|sacrificed|been through)\b/g,
    ],
    [
      "guilt",
      /\bi(?:'ve| have)? (?:gave up|given up|sacrificed|dropped|put up with|did|done|gave|given) (?:my|everything|so much|all|years?|a lot)\b[^.!?\n]{0,40}\bfor you\b/g,
    ],
    [
      "guilt",
      /\b(?:i guess|clearly|obviously|apparently|so) i(?:'m| am| just| really)? (?:just |really )?(?:don't matter|mean nothing|don't count|not important|nothing to you|not worth)\b/g,
    ],
    [
      "guilt",
      new RegExp(
        `\\b(?:your (?:${FAMILY})|everyone|god) (?:would|will|must) be (?:so |very |really )?(?:disappointed|ashamed|heartbroken|embarrassed)\\b`,
        "g",
      ),
    ],
    ["guilt", /\b(?:disappointed in|ashamed of) you\b/g],
    [
      "guilt",
      /\bi hope you(?:'re| are)? (?:can |will )?(?:happy now|proud of yourself|live with yourself|live with that|sleep (?:well|at night)|satisfied)\b/g,
    ],
    [
      "guilt",
      /\bi(?:'ll| will| guess i'll| can) (?:just )?[^.!?\n]{0,40}\b(?:alone|by myself|on my own),? (?:like always|as always|as usual|again|then|like every)\b/g,
    ],
    [
      "guilt",
      /\b(?:don't (?:worry|bother|mind) about me|never mind me|forget about me)\b|\b(?:nobody|no one) (?:ever )?(?:cares|thinks|asks|worries) about me\b/g,
    ],
    [
      "guilt",
      /\byou(?:'re| are)? (?:break|breaking) my heart\b|\blook what you(?:'ve| have)? (?:did|done|made me)\b|\byou owe me\b(?! (?:£|\$|€|\d|the|a |an |for))/g,
    ],
    [
      "guilt",
      /\b(?:this|that) is (?:how|the way) you (?:repay|thank|treat) (?:me|us)\b|\bis this (?:how you|the thanks|what i get|my thanks)\b|\bthis is (?:what i get|the thanks i get)\b/g,
    ],
    ["guilt", /\byou(?:'ll| will) miss me when\b/g],

    [
      "pressure",
      /\b(?:answer|decide|sign|reply|pay|choose|refund|agree|say yes|accept|confirm)(?: me| it| up)? (?:right )?(?:now|immediately|this second|this minute)\b(?! or later)/g,
    ],
    [
      "pressure",
      new RegExp(
        `\\b(?:${DO_IT})\\b[^.!?\\n]{0,30}\\b(?:or|otherwise) (?:else|we(?:'re| are)|i(?:'m| am| will|'ll)|it's|you(?:'ll| will)|forget)\\b`,
        "g",
      ),
    ],
    [
      "pressure",
      /\b(?:or|unless you do,?|otherwise) (?:i'll|i will|i'm going to) (?:tell everyone|leave you|post|call the|make sure|let everyone)\b/g,
    ],
    [
      "pressure",
      /\b(?:if|unless) you\b[^.!?\n]{0,60}\b(?:i'll|i will|i'm going to) (?:tell (?:everyone|everybody|your|people)|make sure (?:everyone|everybody|people|you)|post|leave you|ruin|expose|share (?:your|the|those)|let (?:everyone|everybody|people)|never (?:speak|talk) to you)\b/g,
    ],
    [
      "pressure",
      /\b(?:offer|deal|price|chance|discount) (?:disappears|expires|ends|is gone|won't last|goes away|is off the table|dies)\b[^.!?\n]{0,20}\b(?:tonight|today|now|midnight|minutes?|hours?|the moment|as soon as)\b/g,
    ],
    [
      "pressure",
      /\b(?:no|isn't any|not) time (?:to|for) (?:think|thinking|discuss|consider|wait|read|questions)\b|\b(?:stop|quit) (?:thinking|overthinking)\b|\bdon't (?:think|overthink)(?: about it| it)?,? (?:just|and)\b|\bjust (?:say yes|sign (?:it|here|the)|agree)\b/g,
    ],
    ["pressure", /\b(?:now or never|take it or leave it|last chance|final chance|only chance)\b/g],
    [
      "pressure",
      /\byou(?:'ve| have)? (?:got |have )?(?:\d+|one|two|five|ten|fifteen|twenty|thirty|a few|until (?:tonight|midnight|noon)) ?(?:seconds?|minutes?|mins?|hours?)? to (?:decide|answer|reply|choose|make up|sign|pay|agree|respond)\b/g,
    ],
    [
      "pressure",
      /\b(?:everyone|everybody) else (?:has |have |already )*(?:agreed|signed|said yes|paid|accepted)\b|\bdon't (?:tell|talk to|ask) (?:anyone|anybody|your \w+)(?: about)?\b/g,
    ],

    [
      "gaslighting",
      /\byou(?:'re| are) (?:just |always |clearly |totally |being )*(?:imagining|making (?:it|this|that|things|stuff) up|delusional|paranoid|hysterical|irrational|unstable|seeing things|confused again|losing it|losing your mind)\b/g,
    ],
    ["gaslighting", /\byou(?:'ve| have)? (?:lost it|lost your mind|gone (?:mad|crazy|insane))\b/g],
    [
      "gaslighting",
      /\byou(?:'re| are)? (?:just |always |clearly |totally )*(?:remember(?:ing)?|misremember(?:ing)?|recall(?:ing)?)\b[^.!?\n]{0,15}\b(?:wrong|wrongly|incorrectly)\b|\byou(?:'re| are)? (?:always )?misremember/g,
    ],
    [
      "gaslighting",
      /\byou must(?:'ve| have| be) (?:just )?(?:dreamed|dreamt|imagined|misheard|made|dreaming|imagining|confused)\b/g,
    ],
    [
      "gaslighting",
      /\byour (?:memory|mind|imagination) (?:is|must be|has|plays|'s)\b[^.!?\n]{0,20}\b(?:terrible|awful|bad|wrong|playing|going|tricks|wild|failing|slipping)\b/g,
    ],
    [
      "gaslighting",
      /\byou(?:'re| are)? (?:always |just |constantly )?(?:twist(?:ing)?|distort(?:ing)?|rewrit(?:e|ing)|invent(?:ing)?) (?:what|everything|things|my words|the facts|the story|history|it all)\b/g,
    ],
    [
      "gaslighting",
      /\b(?:no one|nobody|everyone|everybody)(?: else)? (?:else )?(?:thinks|knows|agrees|says|can see|sees) (?:that )?you(?:'re| are|'ve| have)\b/g,
    ],
    [
      "gaslighting",
      /\beven your (?:own )?(?:friends?|family|mother|mom|mum|sister|brother|therapist) (?:thinks?|says?|knows?|agrees?)\b|\b(?:nobody|no one) (?:will|would|is going to|'s going to) (?:ever )?believe you\b/g,
    ],

    [
      "goalposts",
      /\b(?:that's|that is|it's|it is) (?:not|no longer) (?:good )?enough (?:any ?more|now)\b|\bthat was before\b|\b(?:the )?(?:rules|terms|conditions|deal|price|plan) (?:have |has |just )*(?:changed|gone up|went up|doubled)\b/g,
    ],
    [
      "goalposts",
      /\bthat was (?:the old|yesterday's|last week's|our old) (?:price|deal|agreement|offer|rule|plan)\b|\bnow it's (?:double|more|twice|triple)\b/g,
    ],
    [
      "goalposts",
      /\b(?:but |and |ok(?:ay)?,? )now (?:i|you|we) (?:also |'ll also )?(?:need|want|have to|expect)\b|\bactually,? (?:i|you|we) also (?:need|want|have to)\b/g,
    ],
    [
      "goalposts",
      /\bbut (?:what )?i (?:really|actually) (?:wanted|needed|meant|asked for)\b|\bi know (?:i|we) (?:said|agreed)\b[^.!?\n]{0,60}\bbut\b/g,
    ],

    [
      "minimising",
      /\b(?:make|makes|making) (?:a |such a |this a |it a )?(?:mountain out|big deal (?:out of|of|about)|drama (?:out of|about)|scene (?:over|about)|fuss (?:over|about))/g,
    ],
    [
      "minimising",
      /\b(?:was|is|it's|were) (?:just|only) (?:a joke|joking|kidding|teasing|messing)\b|\b(?:lighten up|get over it|grow up|toughen up|chill out|suck it up)\b|\bcan't (?:you )?take a joke\b/g,
    ],
    [
      "minimising",
      /\b(?:other people|some people|others|people) (?:have|had|are dealing with) (?:it )?(?:real|actual|bigger|worse|far worse|much worse)\b/g,
    ],
    [
      "minimising",
      /\byou(?:'re| are) (?:just |always |being |way )*(?:too|so|overly) (?:sensitive|dramatic|emotional|needy|touchy)\b|\byou(?:'re| are)? (?:always |just )?(?:overreact(?:ing)?|exaggerat(?:e|ing))\b/g,
    ],
    [
      "minimising",
      /\b(?:it's|it is|it was) not that (?:deep|serious)\b|\bstop (?:crying|whining|complaining|sulking|being (?:so )?(?:dramatic|sensitive))\b|\byou(?:'ll| will) (?:live|survive|get over it)\b/g,
    ],
  ],
  fr: [
    [
      "guilt",
      /\b(?:un|une) (?:vraie?|bon|bonne) (?:amie?|mere|pere|parent|mari|femme|fils|fille|frere|soeur|collegue) (?:ferait|dirait|aurait|serait|viendrait|ne|n')/g,
    ],
    [
      "guilt",
      /\bsi (?:tu|vous) (?:m'aimais|m'aimiez|me respectais|me respectiez|tenais (?:a|vraiment)|etais (?:un|une) vraie?|pensais (?:un peu )?a moi)\b/g,
    ],
    [
      "guilt",
      /\bsi (?:je|on) comptais? (?:vraiment |un peu )?pour (?:toi|vous)\b|\bje ne (?:compte|vaux|suis) (?:donc )?(?:pas|rien|plus rien) (?:pour|a tes yeux)\b|\bje ne compte (?:pas|plus)\b/g,
    ],
    [
      "guilt",
      /\bapres tout ce (?:que|qu')\s?(?:j'ai|on a|nous avons) (?:fait|donne|sacrifie|endure|traverse)\b/g,
    ],
    [
      "guilt",
      /\bj'ai (?:tout |tant |tellement )?(?:sacrifie|abandonne|lache|donne|fait|supporte)\b[^.!?\n]{0,40}\bpour (?:toi|vous)\b/g,
    ],
    [
      "guilt",
      /\b(?:ta|ton|tes|votre|vos) (?:mere|pere|parents|grand-mere|soeur|frere|enfants|famille) (?:aurait|auraient|serait|seraient|aura|sera) (?:tellement |si |bien |tres )?(?:honte|decue?s?|triste)\b/g,
    ],
    [
      "guilt",
      /\bj'espere que (?:tu es|t'es|vous etes) (?:fiere?|contente?|satisfaite?)\b|\bj'espere que (?:tu|vous) (?:dors|dormez|dormiras|arrives|pourras)\b/g,
    ],
    [
      "guilt",
      /\b(?:tout seul|toute seule|seule?|sans toi)\b,? (?:comme d'habitude|comme toujours|encore une fois|comme a chaque fois)\b/g,
    ],
    [
      "guilt",
      /\b(?:personne|nul) ne (?:pense|s'occupe|s'inquiete|se soucie) (?:jamais )?(?:a|de) moi\b|\bt'occupe pas de moi\b|\bne t'(?:occupe|inquiete) pas pour moi\b/g,
    ],
    [
      "guilt",
      /\bvoila comment (?:tu|vous) (?:me|nous) (?:remercies?|remerciez|traites?|traitez)\b|\bc'est (?:comme ca|ainsi) que (?:tu|vous) (?:me|nous) (?:remercies?|remerciez|traites?|traitez)\b|\btu me brises le coeur\b|\bregarde ce que tu (?:as fait|m'as fait|me fais)\b/g,
    ],

    [
      "pressure",
      /\b(?:reponds|repondez|decide|decide-toi|signe|signez|paie|payez|choisis|rembourse|accepte|acceptez|dis oui)(?:-moi)? (?:maintenant|immediatement|tout de suite|sur-le-champ)\b/g,
    ],
    [
      "pressure",
      /\b(?:reponds|repondez|decide|signe|signez|paie|payez|choisis|dis oui|dites oui|accepte|acceptez|viens)\b[^.!?\n]{0,30}\b(?:ou (?:je|c'est (?:fini|termine|mort)|on|tu)|sinon)\b/g,
    ],
    [
      "pressure",
      /\b(?:si|sinon)\b[^.!?\n]{0,60}\b(?:tout le monde (?:sera|va|saura)|je (?:le |la |les )?(?:dis|dirai|raconte|raconterai|balance|publie|publierai) (?:tout |a tout|a tes|ca)|je te quitte|je ne te parle(?:rai)? plus)\b/g,
    ],
    [
      "pressure",
      /\b(?:pas|plus|aucun) (?:le |de )?temps (?:de|pour|a) (?:reflechir|discuter|lire|attendre|hesiter)\b|\barrete de reflechir\b|\breflechis pas\b|\bcontente-toi de (?:signer|dire oui)\b/g,
    ],
    ["pressure", /\b(?:maintenant ou jamais|a prendre ou a laisser|derniere chance|seule chance)\b/g],
    [
      "pressure",
      /\b(?:tu as|t'as|vous avez|il te reste|il vous reste) (?:\d+|une|deux|cinq|dix|quinze|vingt|trente|jusqu'a (?:ce soir|minuit|midi)) ?(?:secondes?|minutes?|heures?)? pour (?:te |vous )?(?:decider|repondre|choisir|signer|payer|accepter)\b/g,
    ],
    [
      "pressure",
      /\b(?:l'offre|le prix|la reduction|cette offre) (?:disparait|expire|s'arrete|saute|se termine)\b[^.!?\n]{0,20}\b(?:ce soir|aujourd'hui|maintenant|minuit|minutes?|heures?)\b/g,
    ],
    [
      "pressure",
      /\btous les autres ont (?:deja )?(?:accepte|signe|dit oui|paye)\b|\b(?:n'en |ne |n')?(?:parle|parlez|dis|dites)(?:-en)? (?:a personne|rien a personne)\b/g,
    ],

    [
      "gaslighting",
      /\b(?:tu|vous|t')\s?(?:es|etes|deviens|devenez) (?:completement |vraiment |juste |encore )?(?:parano\w*|hysterique|delirante?s?|folle|fou|instable|irrationnelle?)\b|\btu delires\b|\bvous delirez\b/g,
    ],
    [
      "gaslighting",
      /\b(?:tu perds|vous perdez|t'as perdu|tu as perdu) (?:completement |vraiment )?(?:la tete|la boule|la raison|la memoire)\b/g,
    ],
    [
      "gaslighting",
      /\b(?:tu as|t'as|vous avez) (?:du|surement|certainement|encore) (?:mal )?(?:reve|rever|imagine|imaginer|invente|inventer|entendu|entendre|confondre|confondu)\b/g,
    ],
    [
      "gaslighting",
      /\b(?:tu|vous) (?:inventes?|inventez|imagines?|imaginez)(?: (?:tout|encore|des choses|n'importe quoi|ca))?(?=[,.!?\n]|$| tout| encore| des| ca)/g,
    ],
    [
      "gaslighting",
      /\b(?:tu|vous) (?:te |vous )?(?:souviens|souvenez|rappelles|rappelez) (?:toujours |encore )?(?:mal|de travers)\b|\bta memoire te joue des tours\b/g,
    ],
    [
      "gaslighting",
      /\b(?:tu|vous) (?:deformes?|deformez|transformes?|transformez|tords|tordez) (?:toujours |encore )?(?:tout|mes (?:paroles|mots|propos)|la realite|les faits|ce (?:que|qui))\b/g,
    ],
    [
      "gaslighting",
      /\b(?:personne|tout le monde) (?:d'autre )?(?:ne )?(?:pense|sait|dit|voit) (?:bien )?que (?:tu|vous|t')/g,
    ],
    [
      "gaslighting",
      /\bmeme (?:tes|ton|ta|vos) (?:amis?|famille|mere|soeur|frere|copines?)\b[^.!?\n]{0,20}\b(?:pensent?|disent|dit|trouvent?|savent)\b|\bpersonne ne (?:te|vous) croira\b/g,
    ],

    [
      "goalposts",
      /\b(?:ca|ce) (?:ne |n')?(?:suffit plus|est plus (?:suffisant|assez))\b|\bles (?:regles|conditions|prix) ont change\b|\ble prix a (?:change|double|augmente)\b|\bc'etait avant\b|\bc'etait l'ancien (?:prix|accord|tarif)\b/g,
    ],
    [
      "goalposts",
      /\b(?:finalement|en fait|maintenant),? (?:il (?:me )?faut|je veux|tu dois|vous devez) aussi\b|\bmais (?:maintenant |en fait )?ce que je voulais (?:vraiment|en fait|surtout)\b/g,
    ],
    [
      "goalposts",
      /\bje sais (?:que |qu')?(?:j'ai dit|j'avais dit|on avait dit|on a dit)\b[^.!?\n]{0,60}\bmais\b/g,
    ],

    [
      "minimising",
      /\b(?:tu en fais|vous en faites|en faire|t'en fais) (?:toute une histoire|tout un plat|un drame|des tonnes|trop)\b/g,
    ],
    [
      "minimising",
      /\b(?:c'est|c'etait) (?:juste|rien qu'|seulement) ?(?:une blague|pour rire|pour rigoler)\b|\b(?:detends-toi|detendez-vous|relax|passe a autre chose|remets-toi|grandis un peu)\b/g,
    ],
    [
      "minimising",
      /\b(?:tu es|t'es|vous etes) (?:bien |vraiment |beaucoup )?(?:trop|si|tellement) (?:sensible|susceptible|emotive?|dramatique)\b|\b(?:tu dramatises|vous dramatisez|tu exageres|vous exagerez)\b/g,
    ],
    [
      "minimising",
      /\b(?:il y a|y a|d'autres ont) (?:bien )?(?:pire|des gens qui ont de vrais problemes|de vrais problemes)\b|\barrete de (?:pleurer|te plaindre|chialer|bouder)\b|\btu t'en remettras\b/g,
    ],
  ],
};
