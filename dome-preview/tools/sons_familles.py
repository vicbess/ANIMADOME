# Table commune des sons reconnus : lue par reconnaissance.py (quoi, quand), extraire-sons.py (isoler) et descriptif-sons.py (décrire).
# Seuils mesurés le 29 déc. 2026 : 360 sons ESC-50 cachés dans Pyrobeats, réglés sur une moitié, vérifiés sur l'autre (75 % trouvés à volume égal, 32 fausses alertes par heure de musique).
#   b : classes BEATs   tb : seuil BEATs   c / tc : phrases et seuil CLAP (deuxième avis, seulement là où il aide)   n : noms BirdNET (None = tout oiseau restant)
#   en : le son décrit à l'extracteur   fx : effets qui existent déjà dans Animadôme   dit : phrase du descriptif   faible : reconnaissance peu fiable
FAM = {
    'poule': dict(b=['Chicken, rooster', 'Cluck', 'Crowing, cock-a-doodle-doo'], tb=.10, n=['Red Junglefowl', 'Domestic Chicken'], en='chicken clucking', fx=['Volaille'], dit='Des poules caquettent'),
    'dindon': dict(b=['Turkey', 'Gobble'], tb=.10, n=['Wild Turkey'], en='turkey gobbling', fx=['Volaille'], dit='Des dindons glougloutent'),
    'canard': dict(b=['Ducks, geese, waterfowl', 'Quack', 'Honk'], tb=.10, n=['Mallard', 'Canada Goose', 'Graylag Goose'], en='duck quacking', fx=['Volaille'], dit='Des canards cancanent'),
    'corbeau': dict(b=['Crow', 'Caw'], tb=.10, n=['Carrion Crow', 'Hooded Crow', 'Common Raven', 'American Crow'], en='crow cawing', fx=['Chants'], dit='Un corbeau croasse'),
    'oiseau': dict(b=['Bird vocalization, bird call, bird song', 'Chirp, tweet', 'Coo', 'Owl', 'Hoot'], tb=.10, n=None, en='birds chirping', fx=['Chants'], dit='Des oiseaux chantent'),
    'grenouille': dict(b=['Frog', 'Croak'], tb=.10, n=['Marsh Frog', 'Edible Frog', 'Common Frog'], en='frog croaking', fx=['Coassée'], dit='Des grenouilles coassent'),
    'insecte': dict(b=['Insect', 'Cricket', 'Bee, wasp, etc.', 'Fly, housefly', 'Mosquito'], tb=.10, n=[], c=['insects buzzing', 'crickets chirping at night'], tc=-.068, en='insects buzzing', fx=['Stridule'], dit='Des insectes stridulent'),
    'bétail': dict(b=['Cattle, bovinae', 'Moo', 'Sheep', 'Bleat', 'Goat', 'Pig', 'Oink', 'Horse', 'Neigh, whinny', 'Donkey, ass'], tb=.15, n=[], en='farm animal', fx=['Volaille'], dit='Des bêtes de ferme se font entendre'),
    'chien': dict(b=['Dog', 'Bark', 'Howl', 'Bow-wow', 'Yip', 'Growling'], tb=.11, n=[], en='dog barking', fx=['Regard'], dit='Un chien aboie'),
    'voix parlée': dict(b=['Male speech, man speaking', 'Female speech, woman speaking', 'Child speech, kid speaking', 'Speech synthesizer'], tb=.15, n=[], en='person speaking', fx=['Nimbe'], dit='Une voix parle'),
    'chant': dict(b=['Male singing', 'Female singing', 'Choir', 'Singing', 'Chant'], tb=.15, n=[], en='person singing', fx=['Nimbe', 'Ouh'], dit='Une voix chante'),
    'rire': dict(b=['Laughter', 'Giggle', 'Belly laugh', 'Chuckle, chortle', 'Snicker'], tb=.12, n=[], en='person laughing', fx=['Ouh'], dit='Quelqu\'un rit'),
    'bébé': dict(b=['Baby cry, infant cry', 'Crying, sobbing', 'Whimper'], tb=.10, n=[], en='baby crying', fx=['Ouh'], dit='Un bébé pleure'),
    'cri': dict(b=['Screaming', 'Shout', 'Yell'], tb=.15, n=[], en='person screaming', fx=['Ouh'], dit='Un cri éclate'),
    'souffle': dict(b=['Breathing', 'Sigh', 'Gasp', 'Pant'], tb=.11, n=[], en='person breathing', fx=['Didgé'], dit='Une respiration passe'),
    'foule': dict(b=['Crowd', 'Cheering', 'Applause'], tb=.15, n=[], en='crowd cheering', fx=['Étincelles'], dit='Une foule s\'anime'),
    'eau': dict(b=['Water', 'Liquid', 'Pour', 'Gurgling, bubbling', 'Stream, river', 'Drip', 'Splash, splatter', 'Trickle, dribble', 'Plop', 'Water tap, faucet', 'Fill (with liquid)', 'Waterfall'], tb=.21, n=[], c=['water pouring', 'water drops dripping', 'a stream of water'], tc=.004, en='water splashing', fx=['Goutte', 'Fontaine'], dit='De l\'eau coule'),
    'vagues': dict(b=['Waves, surf', 'Ocean'], tb=.10, n=[], c=['sea waves', 'ocean surf'], tc=.007, en='ocean waves', fx=['Vagues', 'Embruns'], dit='Des vagues déferlent'),
    'pluie': dict(b=['Rain', 'Rain on surface', 'Raindrop'], tb=.23, n=[], c=['rain falling', 'heavy rain'], tc=.089, en='rain falling', fx=['Goutte'], dit='Il pleut'),
    'orage': dict(b=['Thunder', 'Thunderstorm'], tb=.10, n=[], en='thunder', fx=['Éclairs'], dit='Le tonnerre gronde'),
    'vent': dict(b=['Wind', 'Howl (wind)'], tb=.31, n=[], en='wind blowing', fx=['Canopée'], dit='Le vent souffle', faible=True),
    'feu': dict(b=['Fire', 'Crackle', 'Wildfire'], tb=.24, n=[], c=['a crackling fire', 'campfire burning'], tc=.066, en='fire crackling', fx=['Flammes', 'Braises'], dit='Un feu crépite'),
    'craquement': dict(b=['Creak', 'Crack', 'Splinter', 'Wood', 'Squeak'], tb=.10, n=[], c=['wood creaking', 'a creaking door'], tc=-.063, en='wood creaking', fx=['Craquement'], dit='Du bois craque'),
    'froissement': dict(b=['Rustle', 'Crumpling, crinkling', 'Paper rustling', 'Crunch', 'Tearing'], tb=.15, n=[], en='leaves rustling', fx=['Chute'], dit='Des feuilles bruissent'),
    'passage': dict(b=['Whoosh, swoosh, swish'], tb=.20, n=[], en='whoosh', fx=['Comètes'], dit='Un souffle traverse l\'air'),
    'choc': dict(b=['Knock', 'Tap', 'Hammer', 'Slam', 'Whack, thwack'], tb=.15, n=[], en='knocking on wood', fx=['Claves'], dit='Des coups secs tombent', faible=True),
    'métal': dict(b=['Clang', 'Chain', 'Keys jangling', 'Coin (dropping)', 'Clatter'], tb=.15, n=[], en='metal clanging', fx=['Clarines'], dit='Du métal tinte'),
    'pas': dict(b=['Walk, footsteps', 'Run', 'Stomp, stamp', 'Shuffle'], tb=.15, n=[], c=['footsteps', 'walking on gravel'], tc=-.002, en='footsteps', fx=['Claves'], dit='Quelqu\'un marche'),
    'verre': dict(b=['Glass shatter', 'Glass chink, clink', 'Glass', 'Smash, crash', 'Breaking', 'Crockery breaking and smashing'], tb=.11, n=[], en='glass breaking', fx=['Étincelles'], dit='Du verre se brise'),
    'cloche': dict(b=['Church bell', 'Bell', 'Mechanical bell', 'Change ringing (campanology)', 'Chime', 'Cowbell', 'Jingle bell'], tb=.10, n=[], en='bell ringing', fx=['Clarines'], dit='Des cloches sonnent'),
    'horloge': dict(b=['Tick', 'Tick-tock', 'Clock'], tb=.10, n=[], c=['a clock ticking'], tc=.006, en='clock ticking', fx=['Claves'], dit='Une horloge bat'),
    'moteur': dict(b=['Engine starting', 'Engine', 'Accelerating, revving, vroom', 'Medium engine (mid frequency)', 'Heavy engine (low frequency)', 'Motorcycle', 'Truck', 'Idling'], tb=.20, n=['Motor vehicle', 'Engine'], c=['an engine running', 'a tractor engine'], tc=-.011, en='engine running', fx=['Tracteur'], dit='Un moteur tourne'),
    'train': dict(b=['Train', 'Rail transport', 'Railroad car, train wagon', 'Train wheels squealing', 'Train horn', 'Train whistle'], tb=.10, n=[], c=['a train passing', 'train on rails'], tc=-.006, en='train passing', fx=['Comètes'], dit='Un train passe'),
    'avion': dict(b=['Helicopter', 'Aircraft', 'Fixed-wing aircraft, airplane', 'Propeller, airscrew', 'Jet engine', 'Aircraft engine'], tb=.10, n=[], en='aircraft flying', fx=['Tourbillon'], dit='Un engin vole', faible=True),
    'explosion': dict(b=['Explosion', 'Boom', 'Eruption', 'Fireworks', 'Firecracker', 'Gunshot, gunfire'], tb=.40, n=[], en='explosion', fx=['Failles'], dit='Une explosion retentit', faible=True),
    'sifflement': dict(b=['Whistle', 'Whistling', 'Kettle whistle', 'Steam whistle'], tb=.15, n=[], en='whistling', fx=['Volute'], dit='Un sifflement monte'),
    'sirène': dict(b=['Siren', 'Civil defense siren', 'Police car (siren)', 'Ambulance (siren)', 'Fire engine, fire truck (siren)'], tb=.10, n=['Siren'], en='siren wailing', fx=['Gyrophare'], dit='Une sirène tourne'),
}
VOIX = ('voix parlée', 'chant', 'rire', 'bébé', 'cri', 'souffle')   # déjà isolées par le stem « voix »
MUSIQUE = ['electronic music', 'a synthesizer playing', 'drums and bass', 'a techno beat']   # ce qu'on retire au score CLAP

def lire_js(p):
    import json
    s = open(p, encoding='utf-8-sig').read(); return json.loads(s[s.index('=') + 1:].strip().rstrip(';'))

def passages(ev, trou=1.0, dur=None):
    """sons.js -> { famille : [[début, fin, confiance], …] } : les réponses des différents outils sur un même moment ne font qu'un passage"""
    out = {}
    for e in sorted(ev, key=lambda e: e['t']):
        L = out.setdefault(e['k'], [])
        if L and e['t'] <= L[-1][1] + trou: L[-1][1] = max(L[-1][1], e['e']); L[-1][2] = max(L[-1][2], e['s'])
        else: L.append([e['t'], e['e'], e['s']])
    return out
