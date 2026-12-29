import type { LexiconSource } from "./lexicon.ts";

/** Entrées françaises. `expression=1.5` remplace le poids par défaut de 1. Les accents sont normalisés. */
export const FR: LexiconSource = {
  hedge: `peut-être | possiblement | probablement | sans doute | j'imagine | je suppose | je crois | je pense | il me semble | on dirait |
    un peu | plus ou moins | en quelque sorte | genre | un genre de | une sorte de | si ça te va | si ça vous va | si possible |
    quand tu peux | quand vous pouvez | à l'occasion | pas sûr | pas sûre | je ne suis pas sûr | je ne suis pas sûre |
    je sais pas trop | je me demandais | éventuellement | apparemment | normalement | à peu près | environ | disons | sans pression`,
  absolute: `toujours | jamais | tout le temps | à chaque fois | chaque fois | sans arrêt | constamment | personne | tout le monde | rien |
    rien du tout | pas une seule fois=1.2 | pas une fois | aucun effort=1.2 | aucune | complètement | totalement | absolument |
    systématiquement=1.2 | sans exception | en permanence | depuis toujours | n'importe quoi=1.3 | le pire=1.2 | la pire=1.2 |
    impossible | éternellement | sans cesse | du matin au soir | tous les jours pareil=1.3 | strictement rien=1.2 | zéro effort=1.2`,
  blame: `tu as fait | tu m'as fait=1.3 | tu fais toujours=1.6 | tu ne fais jamais=1.6 | tu fais jamais=1.6 | tu es toujours=1.4 |
    t'es toujours=1.4 | tu n'es jamais=1.5 | t'es jamais=1.5 | c'est ta faute=1.7 | c'est de ta faute=1.7 | c'est votre faute=1.7 |
    c'est de votre faute=1.7 | à cause de toi=1.5 | à cause de vous=1.5 | par ta faute=1.6 | tu as gâché=1.6 | tu as tout gâché=1.8 |
    tu as oublié | vous avez oublié | tu m'as menti=1.6 | tu mens=1.6 | vous mentez=1.6 | tu t'en fiches=1.5 | tu t'en fous=1.7 |
    vous vous en fichez=1.5 | tu ne penses qu'à toi=1.7 | tu penses qu'à toi=1.7 | tu es égoïste=1.7 | t'es égoïste=1.7 |
    tu es insupportable=1.7 | t'es insupportable=1.7 | tu es ridicule=1.6 | t'es ridicule=1.6 | tu es nul=1.7 | t'es nul=1.7 |
    tu aurais dû | vous auriez dû | tu m'as laissé tomber=1.5 | tu refuses de | vous refusez de | tu m'ignores=1.3 |
    vous m'ignorez=1.3 | tu as tout cassé=1.5 | c'est quoi ton problème=1.6 | comment as-tu pu=1.4 | comment oses-tu=1.7 |
    comment osez-vous=1.7 | tu devrais avoir honte=1.8 | honte à toi=1.7 | tu exagères=1.2 | vous exagérez=1.2`,
  iStatement: `je me sens | je me suis senti | je me suis sentie | je ressens | j'ai besoin | j'aimerais | je voudrais | je préfère |
    je préférerais | je suis inquiet | je suis inquiète | ça m'inquiète | ça m'a blessé | ça m'a blessée | ça m'a fait mal | ça me touche |
    ça compte pour moi | c'est important pour moi | je suis frustré | je suis frustrée | je suis déçu | je suis déçue |
    j'ai été déçu | j'ai été déçue | j'espère | je tiens à | de mon côté | de mon point de vue | si j'ai bien compris |
    ce dont j'ai besoin | j'ai remarqué | je suis contrarié | je suis contrariée | j'étais inquiet | j'étais inquiète |
    je suis mal à l'aise | je me suis senti ignoré | je me suis sentie ignorée`,
  apology: `désolé | désolée | je suis désolé=1.3 | je suis désolée=1.3 | vraiment désolé=1.4 | vraiment désolée=1.4 | pardon |
    je te demande pardon=1.5 | je vous demande pardon=1.5 | excuse-moi=1.2 | excusez-moi=1.2 | je m'excuse=1.3 | mes excuses=1.3 |
    toutes mes excuses=1.5 | je te présente mes excuses=1.5 | je vous présente mes excuses=1.5 | c'est ma faute=1.4 |
    c'est de ma faute=1.4 | mon erreur=1.2 | j'ai eu tort=1.4 | j'avais tort=1.4 | je me suis trompé=1.3 | je me suis trompée=1.3 |
    j'ai fait une erreur=1.3 | je n'aurais pas dû=1.4 | j'aurais pas dû=1.4 | je regrette=1.2 | j'assume=1.2 | je ne voulais pas |
    je voulais pas te blesser=1.3 | j'ai mal réagi=1.3 | j'ai exagéré=1.2 | navré=1.2 | navrée=1.2`,
  acknowledge: `je comprends=1.2 | je te comprends=1.3 | je vous comprends=1.3 | je t'entends=1.3 | j'entends bien=1.1 | j'entends que=1.2 |
    je vois | je vois ce que tu veux dire=1.3 | je vois ce que vous voulez dire=1.3 | tu as raison=1.4 | t'as raison=1.4 |
    vous avez raison=1.4 | c'est vrai=1.1 | c'est juste | c'est normal=1.1 | ça se comprend=1.2 | c'est compréhensible=1.2 |
    je me rends compte=1.2 | je réalise=1.1 | j'imagine que c'était=1.2 | ça a dû être=1.2 | ça doit être dur=1.3 | bien noté |
    c'est noté | bien reçu | compris | je reconnais=1.3 | je sais que c'est dur=1.3 | je sais que ça compte=1.3 |
    je sais que c'est important=1.3 | bonne remarque=1.2 | ça a du sens=1.2 | logique | je peux comprendre=1.2 | effectivement`,
  gratitude: `merci=1.1 | merci beaucoup=1.3 | merci infiniment=1.5 | un grand merci=1.4 | mille mercis=1.4 | merci d'avance | merci à toi=1.2 |
    merci à vous=1.2 | je te remercie=1.3 | je vous remercie=1.3 | merci pour ta patience=1.3 | merci pour votre patience=1.3 |
    merci pour ta réponse=1.2 | merci pour votre réponse=1.2 | merci pour votre retour=1.2 | merci pour ton retour=1.2 |
    merci de m'avoir dit=1.3 | merci de m'avoir prévenu=1.3 | merci de m'avoir prévenue=1.3 | merci de ta compréhension=1.2 |
    merci de votre compréhension=1.2 | c'est gentil=1.2 | c'est très gentil=1.3 | c'est sympa=1.1 | je suis reconnaissant=1.4 |
    je suis reconnaissante=1.4 | ça me touche beaucoup=1.4 | j'apprécie=1.2 | j'apprécie beaucoup=1.3 | ça m'aide beaucoup=1.2`,
  demand: `tu dois=1.2 | vous devez=1.2 | il faut que tu=1.1 | il faut que vous=1.1 | t'as qu'à=1.3 | tu n'as qu'à=1.3 | vous n'avez qu'à=1.3 |
    fais-le=1.2 | faites-le=1.2 | envoie-moi | envoyez-moi | donne-moi | donnez-moi | rends-moi=1.2 | rendez-moi=1.2 | paie-moi=1.3 |
    payez-moi=1.3 | réponds-moi=1.3 | répondez-moi=1.2 | réponds=1.1 | appelle-moi | appelez-moi | dis-moi | dites-moi |
    explique-toi=1.5 | arrête=1.2 | arrêtez=1.2 | arrête de=1.3 | arrêtez de=1.3 | écoute-moi=1.3 | dépêche-toi=1.4 | dépêchez-vous=1.4 |
    j'exige=1.6 | je veux que tu=1.2 | je veux que vous=1.2 | fous-moi la paix=1.8 | laisse-moi tranquille=1.4 | tais-toi=1.8 |
    ferme-la=2 | règle ça=1.2`,
  question: `est-ce que | est-ce qu'on | pourrais-tu | peux-tu me dire | pouvez-vous me dire | pourriez-vous | peux-tu | pouvez-vous | tu peux | vous pouvez | tu pourrais |
    vous pourriez | veux-tu | voulez-vous | as-tu | avez-vous | es-tu | êtes-vous | pourquoi | pourquoi pas | comment ça | comment faire |
    combien | combien de temps | quand est-ce que | c'est quand | où est | où en est | que s'est-il passé | qu'est-ce que | qu'est-ce qui |
    qu'en penses-tu | qu'en pensez-vous | t'en penses quoi | on peut | on pourrait | serait-il possible | y a-t-il | des nouvelles | lequel | laquelle`,
  ultimatum: `sinon=1.2 | sinon je=1.4 | ou sinon=1.5 | dernier avertissement=1.6 | c'est ta dernière chance=1.7 | c'est votre dernière chance=1.7 |
    si tu ne=1.1 | si vous ne=1.1 | à prendre ou à laisser=1.6 | c'est moi ou=1.6 | c'est fini entre nous=1.7 | c'est terminé=1.4 |
    on arrête tout=1.4 | j'en ai fini=1.4 | tu vas le regretter=1.8 | vous allez le regretter=1.8 | tu le regretteras=1.8 |
    vous le regretterez=1.8 | on se verra au tribunal=1.7 | je porte plainte=1.6 | je vais porter plainte=1.6 | je porterai plainte=1.6 |
    mon avocat=1.2 | mise en demeure=1.2 | non négociable=1.2 | point final=1.4 | fin de la discussion=1.5 | ou je pars=1.5 |
    ou je m'en vais=1.5 | une dernière fois et=1.4 | tu l'auras voulu=1.6 | vous l'aurez voulu=1.6 | encore une fois et=1.4`,
  sarcasm: `bah voyons=1.5 | mais bien sûr=1.4 | mais oui c'est ça=1.5 | c'est ça oui=1.4 | bravo champion=1.6 | bien joué hein=1.4 |
    comme c'est pratique=1.5 | comme par hasard=1.5 | quelle surprise=1.4 | tu m'étonnes=1.2 | comme d'habitude=1.2 | comme d'hab=1.2 |
    merci pour rien=1.8 | génial merci=1.3 | super merci=1.2 | tant mieux pour toi=1.3 | tant mieux pour vous=1.3 | la belle affaire=1.3 |
    laisse-moi rire=1.6 | on y croit=1.3 | mon œil=1.4 | félicitations hein=1.4 | si tu le dis=1.2 | si vous le dites=1.2 |
    c'est cela oui=1.4 | quel génie=1.4 | pauvre petit=1.5 | pauvre petite=1.5 | ben tiens=1.4 | m'en fiche=1.3 | peu importe=1.1`,
  minimise: `calme-toi=1.4 | calmez-vous=1.4 | on se calme=1.4 | du calme=1.2 | détends-toi=1.3 | c'est pas grave | ce n'est pas grave |
    c'est pas si grave=1.2 | ce n'est pas si grave=1.2 | c'est rien | ce n'est rien | tu dramatises=1.6 | vous dramatisez=1.6 |
    tu en fais trop=1.5 | t'en fais trop=1.5 | tu fais des histoires=1.5 | vous faites des histoires=1.5 | tu es trop sensible=1.7 |
    t'es trop sensible=1.7 | vous êtes trop sensible=1.7 | c'était une blague=1.3 | c'était pour rire=1.3 | je rigolais=1.1 |
    je plaisantais=1.1 | passe à autre chose=1.4 | tourne la page=1.2 | il y a pire=1.2 | y a pire=1.2 | c'est que de l'argent=1.2 |
    pas de quoi en faire un drame=1.5 | arrête ton cinéma=1.7 | quel cinéma=1.5 | on va pas en mourir=1.2 | et alors=1.1`,
  guilt: `après tout ce que j'ai fait=1.7 | après tout ce que j'ai fait pour toi=1.8 | après tout ce que j'ai fait pour vous=1.8 |
    je t'ai tout donné=1.6 | j'ai tout sacrifié=1.6 | si tu m'aimais=1.8 | si tu m'aimais vraiment=1.8 | si tu tenais à moi=1.7 |
    si tu étais un vrai ami=1.7 | si tu étais une vraie amie=1.7 | un vrai ami=1.4 | une vraie amie=1.4 | un bon fils=1.4 |
    une bonne fille=1.3 | je compte pour rien=1.6 | je ne compte pas pour toi=1.6 | tu me dois bien ça=1.6 | vous me devez bien ça=1.6 |
    c'est comme ça que tu me remercies=1.8 | voilà comment tu me remercies=1.8 | voilà ma récompense=1.6 | regarde ce que tu m'as fait=1.7 |
    tu me brises le cœur=1.5 | tu vas me tuer=1.6 | tu me rends malade=1.6 | je croyais qu'on était amis=1.4 | je te croyais différent=1.4 |
    je te croyais différente=1.4 | je fais tout pour toi=1.6 | je fais tout ici=1.4 | t'inquiète pas pour moi va=1.5 | personne ne pense à moi=1.4`,
  gaslight: `ça n'est jamais arrivé=1.7 | ce n'est jamais arrivé=1.7 | c'est jamais arrivé=1.7 | ça s'est pas passé comme ça=1.4 |
    ça ne s'est pas passé comme ça=1.4 | je n'ai jamais dit ça=1.4 | j'ai jamais dit ça=1.4 | tu imagines des choses=1.8 |
    vous imaginez des choses=1.8 | tu te fais des idées=1.7 | vous vous faites des idées=1.7 | tu te fais des films=1.7 |
    tu inventes=1.6 | vous inventez=1.6 | t'inventes=1.6 | tu es fou=1.8 | tu es folle=1.8 | t'es fou=1.7 | t'es folle=1.7 |
    tu es parano=1.8 | t'es parano=1.8 | vous êtes parano=1.8 | c'est dans ta tête=1.8 | c'est dans votre tête=1.8 |
    tu perds la tête=1.7 | tu perds la mémoire=1.6 | tu te souviens mal=1.6 | vous vous souvenez mal=1.6 | tu déformes tout=1.6 |
    tu déformes mes propos=1.4 | tout le monde pense que tu=1.6 | tout le monde est d'accord avec moi=1.5 | faut te faire soigner=1.8 |
    personne d'autre ne se plaint=1.5`,
  pressure: `tout de suite=1.3 | immédiatement=1.2 | maintenant ou jamais=1.6 | dernière chance=1.5 | dépêche=1.3 | vite=1.1 | urgent |
    c'est urgent=1.2 | au plus vite=1.1 | le temps presse=1.4 | avant qu'il soit trop tard=1.4 | avant qu'il ne soit trop tard=1.4 |
    réponds tout de suite=1.6 | décide-toi=1.5 | décidez-vous=1.5 | décide maintenant=1.6 | tu as jusqu'à=1.2 | vous avez jusqu'à=1.2 |
    ne me fais pas attendre=1.5 | me fais pas attendre=1.5 | je ne le répéterai pas=1.6 | je le répéterai pas=1.6 | plus d'excuses=1.4 |
    tout le monde t'attend=1.4 | tout le monde a dit oui=1.5 | les autres ont accepté=1.5 | dis juste oui=1.5 | réfléchis pas=1.4 |
    ne réfléchis pas=1.4 | t'attends quoi=1.4 | qu'est-ce que tu attends=1.4 | sans délai=1.1`,
  specific: `lundi | mardi | mercredi | jeudi | vendredi | samedi | dimanche | janvier | février | mars | avril | mai | juin | juillet | août |
    septembre | octobre | novembre | décembre | demain | ce soir | la semaine prochaine=0.7 | cette semaine=0.7 | d'ici la fin du mois |
    avant la fin du mois | avant la fin de la semaine | facture | reçu | numéro de commande=1.3 | numéro de suivi=1.2 | référence=1.1 |
    contrat | bail | clause | par écrit | virement | par mail | en pièce jointe | photo | photos | capture d'écran | état des lieux=1.2 |
    par mois | par semaine | pour cent | par exemple | précisément | la caution | le dépôt de garantie=1.2 | le remboursement`,
  agree: `oui | ouais | ok | okay | d'accord=1.3 | je suis d'accord=1.4 | ça marche=1.4 | ça me va=1.4 | ça me convient=1.4 | parfait |
    entendu=1.2 | marché conclu=1.5 | on fait comme ça=1.4 | faisons comme ça=1.4 | bonne idée=1.2 | bien sûr | avec plaisir=1.3 |
    pas de problème | pas de souci | aucun problème | aucun souci | j'accepte=1.5 | je m'en occupe=1.3 | je m'en charge=1.3 | c'est bon |
    c'est bon pour moi=1.4 | vendu | volontiers=1.2 | allons-y=1.2 | nickel | je te l'envoie=1.2 | je vous l'envoie=1.2`,
  refuse: `non | nan | pas question=1.5 | hors de question=1.6 | je ne peux pas | je peux pas | je ne veux pas | je veux pas | je refuse=1.5 |
    ce n'est pas possible=1.1 | c'est pas possible=1.1 | c'est non=1.4 | sûrement pas=1.5 | certainement pas=1.5 | absolument pas=1.6 |
    laisse tomber=1.4 | laissez tomber=1.3 | je ne suis pas d'accord=1.2 | je suis pas d'accord=1.2 | pas d'accord=1.2 |
    ça ne me convient pas | ça me convient pas | ça ne va pas | je préfère pas | je préfère ne pas | je dois refuser=1.2 |
    je vais devoir refuser=1.2 | non merci | sans moi=1.2 | pas intéressé | pas intéressée | pas cette fois | ce n'est pas juste=1.2 |
    c'est pas juste=1.2 | jamais de la vie=1.6`,
  stall: `plus tard | pas maintenant | on verra=1.2 | on verra bien=1.2 | je vais y réfléchir=1.2 | j'y réfléchis=1.1 | laisse-moi réfléchir |
    je te redis=1.1 | je vous redis=1.1 | je reviens vers toi=1.2 | je reviens vers vous=1.2 | je suis occupé=1.1 | je suis occupée=1.1 |
    pas le temps=1.1 | j'ai pas le temps=1.2 | je n'ai pas le temps=1.2 | je te tiens au courant | je vous tiens au courant | je regarde |
    je vais voir | je vérifie | il faut que je vérifie | une autre fois | j'ai oublié | ça dépend | je sais pas | je ne sais pas |
    pas encore | bientôt | un de ces jours | quand j'aurai le temps | en temps voulu | j'attends encore`,
  deflect: `c'est pas la question=1.3 | ce n'est pas la question=1.3 | c'est pas mon problème=1.6 | ce n'est pas mon problème=1.6 |
    c'est pas ma faute=1.3 | ce n'est pas ma faute=1.3 | c'est pas moi=1.3 | ce n'est pas moi=1.3 | et toi alors=1.4 | et toi=1.1 |
    tu fais pareil=1.4 | tu as fait pareil=1.4 | c'est la procédure=1.2 | c'est notre politique=1.2 | ce sont nos conditions=1.2 |
    voyez avec | vois avec | je vois pas le problème=1.2 | je ne vois pas le problème=1.2 | aucun rapport=1.3 | rien à voir=1.2 | bref |
    au fait | d'ailleurs | pourquoi tu reparles de ça=1.4 | ça recommence=1.4 | encore avec ça=1.5 | commence pas=1.4 |
    usure normale=1.1 | tout le monde le fait=1.2 | c'était déjà comme ça | j'y peux rien=1.3 | je n'y peux rien=1.3 | on n'y peut rien=1.3`,
  offer: `et si on=1.2 | et si je=1.1 | je te propose=1.3 | je vous propose=1.3 | je propose=1.3 | je suggère=1.2 | ma proposition=1.3 |
    voilà ce que je propose=1.4 | voici ce que je propose=1.4 | on se retrouve | on peut dire=1.1 | essayons=1.1 | parlons-en | on en parle |
    à la place je peux=1.2 | à la place on peut=1.2 | sinon on peut=1.2 | autre option=1.2 | une option=1.2 | une solution=1.2 | un compromis=1.3 |
    couper la poire en deux=1.4 | on coupe la poire en deux=1.4 | on partage=1.2 | moitié moitié=1.3 | se mettre d'accord=1.2 |
    prochaine étape=1.2 | la prochaine étape=1.2 | dans un premier temps=1.1 | je suis prêt à=1.2 | je suis prête à=1.2 | ça irait si=1.2`,
  warmth: `je t'aime=1.3 | tu me manques=1.2 | prends soin de toi=1.2 | prenez soin de vous=1.2 | j'espère que tu vas bien |
    j'espère que vous allez bien | t'inquiète | ne t'inquiète pas | ne vous inquiétez pas | sans rancune=1.2 | je suis content | je suis contente |
    ça me fait plaisir=1.2 | au plaisir | je tiens à toi=1.4 | tu comptes pour moi=1.4 | notre amitié=1.1 | je suis là pour toi=1.3 |
    je suis de ton côté=1.4 | on est dans la même équipe=1.4 | on va trouver=1.2 | on va s'en sortir=1.3 | on peut arranger ça=1.2 | ensemble |
    bien à toi | bien à vous | cordialement | bonne journée | bonne soirée | bises | bisous | prends ton temps=1.1 | courage`,
};
