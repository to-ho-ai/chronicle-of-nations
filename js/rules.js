/* Chronicle of Nations — rules.js
   All game data lives here. No drawing, no DOM. Change numbers here to rebalance.
   `art` names a Freeciv Amplio2 sprite (see tools/build_art.py); `flag` names a Freeciv flag. */
var RULES = {
  MAX_TURNS: 400,

  /* Governments. penalty: tiles producing more than 2 of anything lose 1. trade: +1 trade on tiles that already have trade.
     free: units supported free per city. martial: max units calming citizens. weary: unhappy per military unit abroad.
     rate: highest science or luxury rate allowed. noSprawl: no extra unhappiness from empire size. */
  GOVS: {
    anarchy:   { name: 'Anarchy',   tech: null,        penalty: 1, trade: 0, free: 2, martial: 3, weary: 0, rate: 0,   desc: 'Between governments: no science or taxes, all trade becomes luxuries.' },
    despotism: { name: 'Despotism', tech: null,        penalty: 1, trade: 0, free: 2, martial: 2, weary: 0, rate: 60,  desc: 'Rule by force. Tiles producing more than 2 of anything lose 1.' },
    monarchy:  { name: 'Monarchy',  tech: 'monarchy',  penalty: 0, trade: 0, free: 3, martial: 3, weary: 0, rate: 70,  desc: 'No tile penalty, cheap armies, strong martial law. Good for war.' },
    republic:  { name: 'Republic',  tech: 'republic',  penalty: 0, trade: 1, free: 1, martial: 0, weary: 1, rate: 80,  desc: '+1 trade on tiles with trade. Armies are costly, no martial law, and each unit abroad makes a citizen unhappy.' },
    chiefdom:  { name: 'Chiefdom',  tech: 'warriorcode', penalty: 1, trade: 0, free: 3, martial: 2, weary: 0, rate: 60, fx: { attackMul: 0.05, milProd: 0.1 }, desc: 'Rule by the strongest warrior: cheap armies, +5% attack and +10% production on military units. Tiles producing more than 2 of anything lose 1.' },
    theocracy: { name: 'Theocracy', tech: 'theology',    penalty: 0, trade: 0, free: 2, martial: 1, weary: 1, rate: 70, fx: { cityFaith: 2, templeContent: 1 }, desc: 'Rule by the faith: +2 faith in every city, and temples calm one more citizen.' },
    merchant:  { name: 'Merchant Republic', tech: 'banking', penalty: 0, trade: 1, free: 1, martial: 0, weary: 1, rate: 80, fx: { goldMul: 0.2, routeBonus: 1 }, desc: 'Rule by the trading houses: +1 trade on tiles with trade, +20% gold and +1 trade on every route. Armies are costly.' },
    autocracy: { name: 'Autocracy', tech: 'industrialization', penalty: 0, trade: 0, free: 3, martial: 3, weary: 0, rate: 80, fx: { prodMul: 0.1, milProd: 0.25 }, desc: 'Rule by one party: +10% production, +25% on military units, strong martial law and no war weariness.' },
    communism: { name: 'Communism', tech: 'industrialization', penalty: 0, trade: 0, free: 3, martial: 3, weary: 1, rate: 80, fx: { prodMul: 0.15, bldCost: 0.8, goldMul: -0.25, content: -1 }, desc: 'Rule by the party for the workers: +15% production and buildings cost 20% less, but \u221225% gold and one fewer content citizen in every city (Police Stations calm an extra citizen).' },
    fascism:   { name: 'Fascism', tech: 'conscription', penalty: 0, trade: 0, free: 4, martial: 3, weary: 2, rate: 70, fx: { milProd: 0.5, unitCost: 0.8, attackMul: 0.1 }, desc: 'Rule by a leader and the army: +50% production on military units, units cost 20% less and attack 10% harder. Other nations trust you less, and war weariness is heavy.' },
    technocracy: { name: 'Technocracy', tech: 'computers', penalty: 0, trade: 1, free: 1, martial: 0, weary: 1, rate: 90, fx: { sciMul: 0.2, spaceProd: 0.25, cultureMul: -0.2 }, desc: 'Rule by experts: +1 trade on tiles with trade, +20% science, space projects 25% faster, but \u221220% culture.' },
    federation: { name: 'Federation', tech: 'economics', penalty: 0, trade: 1, free: 2, martial: 1, weary: 1, rate: 80, fx: { empireFree: 6, loyalPlus: 5, cityT: 1 }, desc: 'A union of self-governing provinces: +1 trade on tiles with trade and in every city, six more cities before empire size causes unrest, and every city gains 5 loyalty a turn.' },
    democracy: { name: 'Democracy', tech: 'democracy', penalty: 0, trade: 1, free: 1, martial: 0, weary: 2, rate: 90,  noSprawl: 1, desc: '+1 trade on tiles with trade and no unrest from empire size. War weariness is twice as heavy.' }
  },
  REVOLUTION_TURNS: 2,
  /* Policy cards: each government has slots of three kinds. Cards unlock with technologies. Cards can be rearranged
     once every POLICY_EVERY turns, and freely right after a change of government. */
  POLICY_SLOTS: { anarchy: { military: 0, economic: 0, civic: 0 }, despotism: { military: 1, economic: 1, civic: 0 },
                  monarchy: { military: 2, economic: 1, civic: 1 }, republic: { military: 1, economic: 2, civic: 1 }, democracy: { military: 1, economic: 2, civic: 2 },
                  chiefdom: { military: 2, economic: 1, civic: 0 }, theocracy: { military: 1, economic: 1, civic: 2 }, merchant: { military: 1, economic: 3, civic: 1 }, autocracy: { military: 3, economic: 2, civic: 0 },
                  communism: { military: 2, economic: 3, civic: 0 }, fascism: { military: 3, economic: 1, civic: 1 }, technocracy: { military: 1, economic: 2, civic: 2 }, federation: { military: 1, economic: 2, civic: 2 } },
  POLICY_EVERY: 10,
  POLICY_KINDS: { military: 'Military', economic: 'Economic', civic: 'Civic' },
  POLICIES: {
    drill:        { name: 'Drill Grounds',      slot: 'military', tech: 'bronze',        desc: 'New land units are veterans.', fx: { landVet: 1 } },
    garrison:     { name: 'Garrisons',          slot: 'military', tech: 'masonry',       desc: 'Units in your cities get +25% defence, and martial law calms one more citizen.', fx: { cityDef: 0.25, martial: 1 } },
    naval:        { name: 'Naval Tradition',    slot: 'military', tech: 'seafaring',     desc: 'Ships get +1 move, and new ships are veterans.', fx: { shipMoves: 1, shipVet: 1 } },
    levies:       { name: 'Feudal Levies',      slot: 'military', tech: 'feudalism',     desc: 'Each city supports one more unit without upkeep.', fx: { unitFree: 1 } },
    medics:       { name: 'Field Medicine',     slot: 'military', tech: 'medicine',      desc: 'Your units heal twice as fast.', fx: { healFast: 1 } },
    professional: { name: 'Professional Army',  slot: 'military', tech: 'leadership',    desc: 'Upgrading units costs half.', fx: { upgradeCost: 0.5 } },
    wareconomy:   { name: 'War Economy',        slot: 'military', tech: 'conscription',  desc: '+25% production on military units.', fx: { milProd: 0.25 } },
    totalwar:     { name: 'Total War',          slot: 'military', tech: 'tactics',       desc: '+15% attack for land units.', fx: { attackMul: 0.15 } },
    granary:      { name: 'Granary Laws',       slot: 'economic', tech: 'pottery',       desc: '+1 food in every city.', fx: { cityF: 1 } },
    godking:      { name: 'God King',           slot: 'economic', tech: 'ceremonial',    desc: '+15% production on wonders.', fx: { wonderProd: 0.15 } },
    colonies:     { name: 'Colonization',       slot: 'economic', tech: 'mapmaking',     desc: 'Settlers cost a third less.', fx: { settlerCost: 0.67 } },
    craftsmen:    { name: 'Craftsmen\u2019s Guilds', slot: 'economic', tech: 'currency', desc: '+1 shield in every city.', fx: { cityP: 1 } },
    caravans:     { name: 'Caravan Trade',      slot: 'economic', tech: 'trade',         desc: 'Each trade route earns +2 trade, and caravans cost a quarter less.', fx: { routeBonus: 2, caravanCost: 0.75 } },
    scholasticism:{ name: 'Scholasticism',      slot: 'economic', tech: 'university',    desc: '+10% science.', fx: { sciMul: 0.1 } },
    mercantilism: { name: 'Mercantilism',       slot: 'economic', tech: 'banking',       desc: '+15% gold, and buying costs 15% less.', fx: { goldMul: 0.15, buyDisc: 0.15 } },
    freemarket:   { name: 'Free Market',        slot: 'economic', tech: 'economics',     desc: '+2 trade in every city.', fx: { cityT: 2 } },
    fiveyear:     { name: 'Five-Year Plan',     slot: 'economic', tech: 'industrialization', desc: '+15% production in every city.', fx: { prodMul: 0.15 } },
    faith:        { name: 'Faith',              slot: 'civic',    tech: 'ceremonial',    desc: 'Temples make one more citizen content.', fx: { templeContent: 1 } },
    patronage:    { name: 'Patronage',          slot: 'civic',    tech: 'writing',       desc: 'Gifts of gold to city-states win 50% more influence.', fx: { giftMul: 0.5 } },
    meritocracy:  { name: 'Meritocracy',        slot: 'civic',    tech: 'codeoflaws',    desc: 'Two more cities before empire size causes unrest.', fx: { empireFree: 2 } },
    diplomacy:    { name: 'Diplomatic Corps',   slot: 'civic',    tech: 'philosophy',    desc: 'Your influence with city-states slips half as fast.', fx: { infSlow: 1 } },
    bread:        { name: 'Bread and Circuses', slot: 'civic',    tech: 'construction',  desc: 'One more content citizen in every city.', fx: { content: 1 } },
    aesthetics:   { name: 'Aesthetics',         slot: 'civic',    tech: 'literacy',      desc: '+1 culture in every city.', fx: { cityCul: 1 } },
    arts:         { name: 'Patron of the Arts', slot: 'civic',    tech: 'monotheism',    desc: 'Great people come 25% faster.', fx: { gpMul: 0.25 } },
    supplydepots: { name: 'Supply Depots',      slot: 'military', tech: 'construction',  desc: 'Your units heal 1 more a turn.', fx: { healPlus: 1 } },
    conscripts:   { name: 'Conscription',       slot: 'military', tech: 'conscription',  desc: 'Land and sea units cost 15% fewer shields.', fx: { unitCost: 0.85 } },
    depth:        { name: 'Defence in Depth',   slot: 'military', tech: 'metallurgy',    desc: 'Units in your territory get +15% defence.', fx: { homeDef: 0.15 } },
    cartography:  { name: 'Cartography Office', slot: 'military', tech: 'navigation',    desc: 'Every unit sees one tile further.', fx: { sight: 1 } },
    coaling:      { name: 'Coaling Stations',   slot: 'military', tech: 'steamengine',   desc: 'Ships get +1 move.', fx: { shipMoves: 1 } },
    surveyors:    { name: 'Land Surveyors',     slot: 'economic', tech: 'math',          desc: 'Settlers and workers cost 20% less.', fx: { settlerCost: 0.8, workerCost: 0.8 } },
    publicworks:  { name: 'Public Works',       slot: 'economic', tech: 'engineering',   desc: '+10% production on buildings and wonders.', fx: { wonderProd: 0.1, prodMul: 0.05 } },
    harbourdues:  { name: 'Harbour Dues',       slot: 'economic', tech: 'seafaring',     desc: '+1 trade in every coastal city.', fx: { coastT: 1 } },
    corporatetax: { name: 'Corporate Tax',      slot: 'economic', tech: 'thecorporation', desc: '+10% gold and +5% science.', fx: { goldMul: 0.1, sciMul: 0.05 } },
    greenplan:    { name: 'Green New Plan',     slot: 'economic', tech: 'renewables',    desc: '+10% production and +1 food in every city.', fx: { prodMul: 0.1, cityF: 1 } },
    exchange:     { name: 'Cultural Exchange',  slot: 'civic',    tech: 'drama',         desc: 'Each trade route brings +1 trade, and great people come 10% faster.', fx: { routeBonus: 1, gpMul: 0.1 } },
    schools:      { name: 'Public Schools',     slot: 'civic',    tech: 'printingpress', desc: '+10% science.', fx: { sciMul: 0.1 } },
    pilgrims:     { name: 'Pilgrim Roads',      slot: 'civic',    tech: 'monotheism',    desc: '+1 faith in every city.', fx: { cityFaith: 1 } },
    museums:      { name: 'Public Museums',     slot: 'civic',    tech: 'archaeology',   desc: '+2 culture in every city.', fx: { cityCul: 2 } },
    openinternet: { name: 'Open Internet',      slot: 'civic',    tech: 'socialmedia',   desc: '+15% science and +1 culture in every city.', fx: { sciMul: 0.15, cityCul: 1 } },
    propaganda:   { name: 'Propaganda',         slot: 'civic',    tech: 'radio',         desc: 'War weariness is halved.', fx: { wearyHalf: 1 } },
    censorship:   { name: 'Censorship',         slot: 'civic',    tech: 'massmedia',     desc: 'One more content citizen in every city, but \u221210% science and \u221215% culture.', fx: { content: 1, sciMul: -0.1, cultureMul: -0.15 } },
    welfare:      { name: 'Welfare State',      slot: 'civic',    tech: 'sanitation',    desc: 'One more content citizen in every city; each city costs 2 gold a turn.', fx: { content: 1, cityUpkeep: 2 } },
    secretpolice: { name: 'Secret Police',      slot: 'civic',    tech: 'espionage',     desc: 'Foreign spy missions in your cities succeed far less often, and rebels rarely rise.', fx: { secretPolice: 1 } },
    tariffs:      { name: 'Tariffs',            slot: 'economic', tech: 'economics',     desc: 'Trade routes with foreign cities earn you +2 trade each, and theirs earn 1 less from you. Your trading partners resent it.', fx: { tariff: 1 } },
    rationing:    { name: 'Rationing',          slot: 'economic', tech: 'conscription',  desc: 'While you are at war, cities neither starve nor grow.', fx: { ration: 1 } },
    autarky:      { name: 'Autarky',            slot: 'economic', tech: 'industrialization', desc: 'One more content citizen in every city, but you cannot trade luxuries or strategic resources with other nations.', fx: { autarky: 1, content: 1 } }
  },

  /* Trade routes follow a path on the map. An enemy (or barbarian) military unit standing on it plunders the route: it
     earns nothing that turn and the next, and the raider takes `loot` x its value in gold. Caravans pave one tile of road
     along the route every `roadEvery` turns. A route to another nation carries `techShare` x its value in science towards
     the technology you are researching, if they already know it. */
  TRADE: { minDist: 9, maxRoutes: 3, loot: 3, roadEvery: 3, techShare: 0.5 },
  /* Culture: each city collects culture every turn from its buildings and wonders. As it passes each level the city's
     borders reach further (radius in tiles). Strong culture can win over a neighbour's unhappy city. */
  CULTURE: { levels: [0, 20, 120, 500, 1800, 6000], names: ['Poor', 'Fledgling', 'Developing', 'Refined', 'Influential', 'Legendary'],
             radius: [2, 2, 2, 3, 4, 5], wonder: 3, palace: 2, flipChance: 0.04, legendaryCities: 3,
             /* borders grow one tile at a time: each new tile costs tileBase + tileGrow x tiles already added; a new level adds levelTiles at once */
             tileBase: 12, tileGrow: 6, levelTiles: 2 },
  /* Open borders: units of a nation at peace may not enter your land unless you have agreed open borders (or are allies,
     or one is the other's vassal). Diplomats, explorers, caravans, missionaries, archaeologists and Great People may pass.
     Optional rule (Advanced setup). */
  OB: { turns: 30 },
  /* Ranged units strike without taking damage back. Their attack is mul x attack strength, over a number of rounds;
     each round won takes 1 hit point. The number is the reach in tiles. */
  RANGED: { rounds: 4, mul: 0.85, units: { archer: 1, slinger: 1, bowman: 1, camelarcher: 1, catapult: 1, cannon: 1, artillery: 2, howitzer: 2, frigate: 1, shipline: 1, cruiser: 2, battleship: 2 } },
  /* Great People: culture and wonders earn Great People points; each new Great Person costs more. */
  GREAT: { base: 120, growth: 1.45 },
  /* Experience and promotions. Units earn experience (XP) in battle: a win in attack brings `win` (+`upset` more when
     the odds were against them), surviving an attack brings `defend`. Barbarians teach nothing past `barbCap` XP.
     Every threshold in PROMO_XP is a new level, and each level is one promotion to choose. */
  PROMO_XP: [5, 12, 21, 32, 45, 60, 77, 96, 118, 142],
  XP: { win: 2, upset: 2, defend: 2, barbCap: 10, gg: 1 },
  /* Great Generals are born from battle: each XP your units earn adds a point; the first needs `base` points, each
     later one `growth` times more. A Great General gives land units within `auraR` tiles +`aura` attack and defence,
     and those units earn `gg` extra XP per fight. A citadel deals `citadelDmg` damage to adjacent enemies every turn. */
  GG: { base: 25, growth: 1.6, aura: 0.15, auraR: 2, citadelDmg: 2, sunTzu: 0.5 },
  /* dom: land (foot, horse, siege, tank), sea, air or all; kinds limits to some unit kinds; req: any of these first.
     atk/def: always; open: attacking a tile of open ground; rough: fighting in or into rough ground; city: attacking
     a city; garrison: defending a city; vsMounted: against mounted units and tanks; vsLand: ships attacking land;
     vsAir: against aircraft; heal, medic, march, blitz, moves: see desc. */
  PROMOS: {
    veteran:   { name: 'Veteran', dom: 'all', desc: '+50% attack and defence, the same as veteran training.', vetPick: 1 },
    combat1:   { name: 'Combat I', dom: 'all', atk: 0.1, def: 0.1, desc: '+10% attack and defence.' },
    combat2:   { name: 'Combat II', dom: 'all', atk: 0.1, def: 0.1, req: ['combat1'], desc: '+10% more attack and defence.' },
    combat3:   { name: 'Combat III', dom: 'all', atk: 0.15, def: 0.15, req: ['combat2'], desc: '+15% more attack and defence.' },
    shock1:    { name: 'Shock I', dom: 'land', kinds: ['foot', 'horse', 'tank'], open: 0.2, desc: '+20% attack against units on open ground.' },
    shock2:    { name: 'Shock II', dom: 'land', kinds: ['foot', 'horse', 'tank'], open: 0.2, req: ['shock1'], desc: '+20% more attack against units on open ground.' },
    drill1:    { name: 'Drill I', dom: 'land', kinds: ['foot', 'horse', 'tank'], rough: 0.2, desc: '+20% attack and defence in rough ground (forest, jungle, hills, mountains, swamp).' },
    drill2:    { name: 'Drill II', dom: 'land', kinds: ['foot', 'horse', 'tank'], rough: 0.2, req: ['drill1'], desc: '+20% more in rough ground.' },
    raider1:   { name: 'City Raider I', dom: 'land', kinds: ['foot', 'siege', 'tank'], city: 0.25, desc: '+25% attack against cities.' },
    raider2:   { name: 'City Raider II', dom: 'land', kinds: ['foot', 'siege', 'tank'], city: 0.25, req: ['raider1'], desc: '+25% more attack against cities.' },
    garrison1: { name: 'Garrison I', dom: 'land', kinds: ['foot', 'tank'], garrison: 0.25, desc: '+25% defence in a city.' },
    garrison2: { name: 'Garrison II', dom: 'land', kinds: ['foot', 'tank'], garrison: 0.25, req: ['garrison1'], desc: '+25% more defence in a city.' },
    ambush:    { name: 'Ambush', dom: 'land', kinds: ['foot', 'horse', 'tank'], vsMounted: 0.5, req: ['combat1', 'drill1'], desc: '+50% against mounted units and tanks.' },
    medic:     { name: 'Medic', dom: 'land', kinds: ['foot', 'horse', 'tank'], medic: 1, req: ['combat1', 'drill1', 'garrison1'], desc: 'Units on this tile and next to it heal 1 more each turn.' },
    march:     { name: 'March', dom: 'land', kinds: ['foot', 'horse', 'tank'], march: 1, req: ['medic'], desc: 'Heals every turn, even after moving or fighting.' },
    blitz:     { name: 'Blitz', dom: 'land', kinds: ['horse', 'tank'], blitz: 1, req: ['shock2'], desc: 'The first attack each turn costs only a third of a move, so it can attack again.' },
    mobility:  { name: 'Mobility', dom: 'land', kinds: ['horse', 'tank', 'siege'], moves: 1, req: ['combat2', 'shock2', 'drill2', 'raider2'], desc: '+1 move.' },
    amphibious:{ name: 'Amphibious', dom: 'land', kinds: ['foot'], amph: 1, req: ['combat1'], desc: 'Can attack straight from a ship.' },
    gunnery:   { name: 'Coastal Raider', dom: 'sea', vsLand: 0.4, desc: '+40% attack against units on land and coastal cities.' },
    navigator: { name: 'Navigator', dom: 'sea', moves: 1, req: ['combat1', 'gunnery'], desc: '+1 move.' },
    damagectl: { name: 'Damage Control', dom: 'sea', heal: 2, req: ['combat1'], desc: 'Heals 2 a turn at sea.' },
    ace:       { name: 'Air Ace', dom: 'air', vsAir: 0.3, desc: '+30% against aircraft.' },
    bombard:   { name: 'Siege Bombing', dom: 'air', city: 0.25, req: ['combat1'], desc: '+25% attack against cities.' }
  },
  /* City loyalty, 0-100. Each turn it moves by the sum of:
     pressure: citizens of cities within `range` tiles pull it their way, (range + 1 - distance) / (range + 1) per citizen
       (the city's own citizens count `home` times);
       loyalty change = `scale` x (own - foreign) / (smaller of the two + 0.5), between -cap and +cap. A Golden Age
       multiplies your own pressure by `golden`, a Dark Age by `dark`. City-states count for `csW`.
     capital, governor (once established), garrison (a military unit in the city), disorder, happy (more happy than unhappy),
     faith (follows the faith your nation founded).
     At 0 the city rebels: it joins the nation pulling hardest on it, or if none, rebels rise and loyalty resets to `reset`.
     A captured city starts at `captured`. */
  LOYALTY: { range: 7, home: 2, scale: 5, cap: 10, golden: 1.5, dark: 0.5, csW: 0.5, capital: 8, governor: 8, garrison: 2,
             disorder: -6, happy: 1, faith: 1, captured: 50, reset: 40, warn: 30 },
  /* Governors. Earn titles from technologies (GOV_TITLE_TECHS) and from each golden or heroic age; spend a title to appoint
     a governor or to give one a promotion. A governor takes `establish` turns to settle into a new city, then gives
     its base effect, its promotions and +8 loyalty there. fx keys are read by the engine (see govFx). */
  GOV_TITLE_TECHS: ['codeoflaws', 'monarchy', 'philosophy', 'feudalism', 'theology', 'banking', 'democracy', 'economics', 'sanitation', 'electricity', 'thecorporation', 'computers'],
  GOV_ESTABLISH: 5,
  GOVERNORS: {
    steward: { name: 'The Steward', role: 'Growth', icon: '☘', color: '#7ed36b', base: '+15% food in the city.', fx: { foodPct: 0.15 },
      titles: { granaries: { name: 'Granaries', desc: '+2 food.', fx: { food: 2 } },
                works: { name: 'Public Works', desc: 'Settlers and workers built here cost 30% less.', fx: { civCost: 0.3 } },
                abundance: { name: 'Abundance', desc: '+1 content citizen and +10% more food.', fx: { content: 1, foodPct: 0.1 } } } },
    treasurer: { name: 'The Treasurer', role: 'Wealth', icon: '◉', color: '#f0c040', base: '+20% gold in the city.', fx: { goldPct: 0.2 },
      titles: { markets: { name: 'Market Rights', desc: '+2 trade on each trade route from the city.', fx: { routeT: 2 } },
                taxes: { name: 'Tax Farmer', desc: '+1 gold for every 2 citizens.', fx: { goldPop: 0.5 } },
                contracts: { name: 'Contracts', desc: 'Buying here costs 20% less.', fx: { buyDisc: 0.2 } } } },
    marshal: { name: 'The Marshal', role: 'Defence', icon: '⚔', color: '#ec7a5c', base: 'Units in the city defend with +30% strength.', fx: { cityDef: 0.3 },
      titles: { drill: { name: 'Drill Master', desc: 'Units trained here start with enough experience for one promotion.', fx: { startXp: 1 } },
                bastion: { name: 'Bastion', desc: '+30% more defence, and the city heals its garrison fully each turn.', fx: { cityDef: 0.3, heal: 1 } },
                muster: { name: 'Muster', desc: '+25% production on military units.', fx: { milPct: 0.25 } } } },
    scholar: { name: 'The Scholar', role: 'Learning', icon: '✦', color: '#7fb6ff', base: '+15% science in the city.', fx: { sciPct: 0.15 },
      titles: { librarian: { name: 'Librarian', desc: '+10% more science.', fx: { sciPct: 0.1 } },
                patron: { name: 'Patron', desc: '+2 culture and +25% Great Person points from the city.', fx: { cul: 2, gpPct: 0.25 } },
                researcher: { name: 'Researcher', desc: '+15% more science.', fx: { sciPct: 0.15 } } } },
    cleric: { name: 'The Cleric', role: 'Faith', icon: '✡', color: '#d9a8ff', base: '+2 faith and +1 content citizen in the city.', fx: { faith: 2, content: 1 },
      titles: { pilgrims: { name: 'Pilgrims', desc: '+2 faith and +2 culture.', fx: { faith: 2, cul: 2 } },
                preacher: { name: 'Preacher', desc: 'The city’s religion presses twice as hard on the cities around it.', fx: { press: 1 } },
                harmony: { name: 'Harmony', desc: '+1 more content citizen.', fx: { content: 1 } } } },
    architect: { name: 'The Architect', role: 'Production', icon: '⚒', color: '#c9a36a', base: '+15% production in the city.', fx: { prodPct: 0.15 },
      titles: { builder: { name: 'Master Builder', desc: '+25% production on wonders.', fx: { wonderPct: 0.25 } },
                foundry: { name: 'Foundry', desc: '+2 shields.', fx: { prod: 2 } },
                engineer: { name: 'Engineer', desc: '+10% more production.', fx: { prodPct: 0.1 } } } },
    envoy: { name: 'The Envoy', role: 'Loyalty', icon: '⚑', color: '#66d0c0', base: 'Your other cities within 7 tiles gain +2 loyalty a turn.', fx: { aura: 2 },
      titles: { unity: { name: 'Unity', desc: '+2 more loyalty a turn for your cities within 7 tiles.', fx: { aura: 2 } },
                propaganda: { name: 'Propaganda', desc: 'Foreign cities within 7 tiles lose 2 loyalty a turn.', fx: { propaganda: 2 } },
                diplomat: { name: 'Diplomat', desc: 'Your influence with city-states within 10 tiles grows by 1 a turn.', fx: { csInf: 1 } } } }
  },
  /* Districts: special quarters a city builds on one of its tiles (not the centre). A district tile is no longer worked
     as farmland; instead it yields `base` plus its adjacency bonus each turn (rounded down): adj lists what counts, per
     neighbouring tile: mountains, hills, forest, jungle (terrain), river, mine, nw (natural wonder), district (another
     district), center (the city centre), seaRes (a resource in the sea), port (a Port district), wonder (each wonder in the
     city, if the district touches the city centre). A city has room for 1 district, plus 1 for every `per` citizens
     beyond the first. Cost rises by `eraCost` for every era the nation has reached. y: sci, gold, prod, faith or cul. */
  DISTRICT_RULES: { per: 3, eraCost: 15, base: 1 },
  DISTRICTS: {
    campus: { name: 'Campus', y: 'sci', tech: 'writing', cost: 60, color: '#5e8fe0', glyph: '✦', adj: { mountains: 1, jungle: 0.5, nw: 1, district: 0.5 },
      desc: 'Science: +1 for each mountain or natural wonder next to it, +½ for each jungle or other district.' },
    holy: { name: 'Holy Site', y: 'faith', tech: 'ceremonial', cost: 50, color: '#b78ae6', glyph: '✡', adj: { mountains: 1, nw: 2, forest: 0.5, district: 0.5 },
      desc: 'Faith: +1 for each mountain, +2 for each natural wonder, +½ for each forest or other district next to it.' },
    commercial: { name: 'Commercial Hub', y: 'gold', tech: 'currency', cost: 60, color: '#e0b440', glyph: '◉', adj: { river: 2, port: 2, district: 0.5 },
      desc: 'Gold: +2 on or beside a river, +2 next to a Port, +½ for each other district next to it.' },
    port: { name: 'Port', y: 'gold', tech: 'mapmaking', cost: 50, water: true, color: '#3fa7c9', glyph: '⚓', adj: { center: 2, seaRes: 1, district: 0.5 },
      desc: 'Built on the coast. Gold: +2 next to the city centre, +1 for each sea resource, +½ for each other district next to it.' },
    industrial: { name: 'Industrial Zone', y: 'prod', tech: 'invention', cost: 70, color: '#c07a45', glyph: '⚒', adj: { mine: 1, hills: 0.5, district: 0.5 },
      desc: 'Shields: +1 for each mine, +½ for each hill or other district next to it.' },
    theater: { name: 'Theater Square', y: 'cul', tech: 'literacy', cost: 60, color: '#e0708f', glyph: '♫', adj: { wonder: 1, nw: 1, district: 0.5 }, works: 2,
      desc: 'Culture: +1 for each wonder in the city (if it touches the city centre) or natural wonder next to it, +½ for each other district. Holds 2 Great Works.' },
    encampment: { name: 'Encampment', y: null, tech: 'bronze', cost: 50, color: '#c4513d', glyph: '⚔', adj: {}, xp: 3, def: 0.25,
      desc: 'Military units trained in the city start with 3 experience, and the city defends with +25% strength.' }
  },
  /* Great Works and tourism. Great Writers, Artists and Musicians create Great Works, which fill slots in buildings
     (SLOTS: building -> { writing, art, music, any }); each gives culture and tourism every turn (WORKS). A city's tourism
     is its works, plus `wonder` per wonder and `nw` per natural wonder in its borders, times the nation's multipliers
     (`techs`). Tourism accumulates as visitors to every nation you have met and are at peace with, with `mods` for a trade
     route between you, a shared faith and an alliance. You are culturally dominant over a nation once your visitors there
     outnumber its domestic tourists (its lifetime culture x `domestic`, and at least `floor` per turn played). Tourism is
     scaled by the nation's era (`era`). Dominant over every other nation once in era `winEra` or later: a culture victory. */
  WORKS: { writing: { name: 'Great Work of Writing', cul: 2, tour: 2 }, art: { name: 'Great Work of Art', cul: 3, tour: 3 }, music: { name: 'Great Work of Music', cul: 4, tour: 4 }, artifact: { name: 'Artifact', cul: 2, tour: 1 } },
  SLOTS: { museum: { artifact: 2 }, palace: { any: 1 }, library: { writing: 1 }, university: { writing: 1 }, cathedral: { art: 1 }, amphitheatre: { music: 1 }, d_theater: { any: 2 },
           greatlib: { writing: 2 }, michelangelo: { art: 2 }, shakespeare: { writing: 2 }, bach: { music: 2 }, artemis: { art: 1 } },
  TOURISM: { era: [0.25, 0.35, 0.5, 0.75, 1, 1.25], winEra: 5, floor: 4, wonder: 2, nw: 3, techs: { electricity: 0.25, radio: 0.25, computers: 0.5 }, internet: 0.5, mods: { route: 0.25, faith: 0.25, ally: 0.25 }, domestic: 0.5, hold: 10 },
  GOLDEN_TURNS: 8,
  UN: { every: 10, need: 0.66 },
  /* Barbarians. Land raiders come from visible camps: each camp keeps a defender and sends out raiders every so often
     until someone clears it. Sea raids still arrive by ship. campLand = land tiles per camp (the cap on camps);
     campEvery = turns between new camps; raidStart = first turn camps send raiders; raidEvery = turns between raids from one camp. */
  /* Difficulty levels, easiest first. For rivals: prod, sci, gold multiply their shields, science and gold; grow
     multiplies the food their cities need to grow; content is their content citizens per city (the player gets
     `you`); combat multiplies their units' strength (the player's units defend with `youDef`); war scales how readily
     they start wars, expand how many cities they aim for; start gives them extra settlers and warriors at the start
     (`youStart` for the player). barbStr multiplies barbarian strength, barbFreq how often they appear and raid.
     Old saves: easy -> chieftain, normal -> prince, hard -> king. */
  /* wonders: how keen computer leaders are to start a wonder (1 = normal). wonderCap: on the easier levels, the most
     wonders one computer nation will build per era it has reached (rounded down; 0 = no limit). wonderCost: what
     wonders cost computer nations, relative to you. */
  DIFFICULTY: {
    order: ['settler', 'chieftain', 'warlord', 'prince', 'king', 'emperor', 'deity'],
    settler:   { name: 'Settler',   desc: 'For learning the game: rivals are slow, few and peaceable, and rarely build wonders; barbarians are weak.', prod: 0.6, sci: 0.6, gold: 0.7, grow: 1.35, content: 3, you: 6, combat: 0.85, youDef: 1.25, war: 0.25, expand: 0.55, start: [0, 0], youStart: [1, 1], barbStr: 0.55, barbFreq: 0.5, wonders: 0.2, wonderCap: 0.5, wonderCost: 1.5 },
    chieftain: { name: 'Chieftain', desc: 'Easy: rivals are well behind you, slow to fight and build few wonders.', prod: 0.75, sci: 0.75, gold: 0.8, grow: 1.2, content: 3, you: 5, combat: 0.9, youDef: 1.15, war: 0.45, expand: 0.65, start: [0, 0], youStart: [1, 0], barbStr: 0.7, barbFreq: 0.65, wonders: 0.35, wonderCap: 0.75, wonderCost: 1.3 },
    warlord:   { name: 'Warlord',   desc: 'Relaxed: rivals are a little behind you and build fewer wonders.', prod: 0.9, sci: 0.9, gold: 0.9, grow: 1.1, content: 4, you: 5, combat: 0.95, youDef: 1.1, war: 0.7, expand: 0.8, start: [0, 0], youStart: [0, 0], barbStr: 0.8, barbFreq: 0.8, wonders: 0.6, wonderCap: 1.25, wonderCost: 1.15 },
    prince:    { name: 'Prince',    desc: 'Even: everyone plays by the same rules.', prod: 1, sci: 1, gold: 1, grow: 1, content: 4, you: 4, combat: 1, youDef: 1, war: 1, expand: 1, start: [0, 0], youStart: [0, 0], barbStr: 0.9, barbFreq: 1, wonders: 1, wonderCap: 0 },
    king:      { name: 'King',      desc: 'Hard: rivals produce and research faster and start with an extra settler.', prod: 1.15, sci: 1.15, gold: 1.1, grow: 0.95, content: 4, you: 3, combat: 1.05, youDef: 1, war: 1.25, expand: 1.1, start: [1, 0], youStart: [0, 0], barbStr: 1, barbFreq: 1.2, wonders: 1.1, wonderCap: 0 },
    emperor:   { name: 'Emperor',   desc: 'Very hard: rivals are much stronger and more warlike.', prod: 1.3, sci: 1.3, gold: 1.25, grow: 0.9, content: 5, you: 3, combat: 1.1, youDef: 1, war: 1.5, expand: 1.2, start: [1, 1], youStart: [0, 0], barbStr: 1.1, barbFreq: 1.4, wonders: 1.25, wonderCap: 0 },
    deity:     { name: 'Deity',     desc: 'Brutal: every advantage goes to your rivals.', prod: 1.5, sci: 1.5, gold: 1.4, grow: 0.8, content: 6, you: 3, combat: 1.15, youDef: 1, war: 1.8, expand: 1.3, start: [2, 2], youStart: [0, 0], barbStr: 1.2, barbFreq: 1.6, wonders: 1.4, wonderCap: 0 }
  },
  BARB: { start: 60, every: 15, villages: 40,
          campLand: { rare: 280, normal: 150, raging: 95 }, campEvery: { rare: 24, normal: 13, raging: 7 },
          raidStart: { rare: 70, normal: 40, raging: 20 }, raidEvery: 22, raiders: 2, reward: 25 },

  /* City-states: independent single-city nations. Nations earn influence with them (gifts, quests, protection); it
     decays by 1 every other turn toward 0. At `friend` influence a nation gets the city-state's friend bonus; the one nation with
     the most influence at `ally` or above is its ally (bigger bonus, its resources and its UN vote).
     Each city-state also has a unique bonus (`bonus`, effects in `fx`) that only its ally gets, and it joins its ally's wars.
     Gold and culture bonuses grow by half for every world era. Militaristic: a free unit every N turns. */
  CS: { friend: 30, ally: 60, max: 120, min: -100, quest: 40, help: 45, helpKills: 3, protect: 8, route: 12, capture: -50, liberate: 90,
        questChance: 0.12, questTurns: 40, war: -60, feud: 70, greatGift: 45,
        /* bullying: you need ratio x the city-state's military strength within 6 tiles of its city */
        bullyRatio: 1.5, bullyEvery: 20, bullyGold: -30, bullyWorker: -50, bullyOthers: -6,
        count: { small: 4, standard: 6, large: 8, huge: 10, gigantic: 12, colossal: 15, titanic: 18 }, earthCount: { small: 6, large: 10 },
        TYPES: {
          maritime:     { name: 'Maritime',     friend: { food: 2 }, ally: { food: 4, foodAll: 1 },
                          desc: 'Friends get +2 food in their capital; the ally gets +4 food in its capital and +1 in every other city.' },
          mercantile:   { name: 'Mercantile',   friend: { gold: 3, lux: 1 }, ally: { gold: 7, lux: 1 },
                          desc: 'Friends get +3 gold a turn and the city-state’s luxury; the ally gets +7 gold a turn. Gold grows with the era.' },
          cultured:     { name: 'Cultured',     friend: { cult: 3 }, ally: { cult: 7 },
                          desc: 'Friends get +3 culture a turn in their capital; the ally gets +7. Culture grows with the era.' },
          militaristic: { name: 'Militaristic', friend: { unit: 20 }, ally: { unit: 11 },
                          desc: 'Friends receive a free military unit every 20 turns; the ally every 11 turns.' }
        } },
  /* Natural wonders: rare tiles with extra yield (f, p, t when worked) and culture for the city whose borders hold them.
     No city or improvement can be built on one. The first nation to find each one is rewarded. Each also has its own
     power (`pow`, described by `power`): adj = bonus on the tiles next to it; city = bonus for the city whose borders hold it
     (faith, gold, content, sciPct, prodPct, wonderPct); near = bonus for its owner's cities within r tiles; vet, def, heal, erupt. */
  NATURAL: {
    kilimanjaro: { name: 'Mount Kilimanjaro', kind: 'land', terrain: ['mountains'], set: 'mountains', art: 'peak', f: 2, p: 1, t: 0, cult: 2, desc: 'A lone snow-capped volcano rising from the African plains.', pow: { adj: { f: 1 } }, power: '+1 food on every tile next to it.', earth: { small: [51, 29], large: [93, 57] } },
    everest: { name: 'Mount Everest', kind: 'land', terrain: ['mountains'], set: 'mountains', art: 'peak', f: 0, p: 2, t: 1, cult: 3, desc: 'The highest mountain on Earth.', pow: { city: { faith: 2 }, vet: 1 }, power: '+2 faith in its city, and land units trained there start as veterans.', earth: { small: [62, 20], large: [116, 40] } },
    fuji: { name: 'Mount Fuji', kind: 'land', terrain: ['mountains'], set: 'mountains', art: 'cone', f: 1, p: 1, t: 1, cult: 3, desc: 'A perfect volcanic cone, sacred and endlessly painted.', pow: { city: { faith: 2 }, near: { content: 1, r: 8 } }, power: '+2 faith in its city, and +1 content citizen in each of your cities within 8 tiles.', earth: { small: [77, 15], large: [141, 34] } },
    matterhorn: { name: 'Matterhorn', kind: 'land', terrain: ['mountains'], set: 'mountains', art: 'horn', f: 0, p: 2, t: 1, cult: 2, desc: 'A sheer pyramid of rock above the Alpine valleys.', pow: { adj: { p: 1 }, def: 0.25 }, power: '+1 shield on tiles next to it; your units on or next to it, or in its city, defend with +25% strength.', earth: { small: [45, 15], large: [79, 28] } },
    paine: { name: 'Torres del Paine', kind: 'land', terrain: ['mountains'], set: 'mountains', art: 'horn', f: 1, p: 1, t: 1, cult: 2, desc: 'Granite towers over glacial lakes at the end of the world.', pow: { adj: { f: 1, p: 1, t: 1 } }, power: '+1 food, shield and trade on every tile next to it.', earth: { small: [26, 33], large: [42, 70] } },
    krakatoa: { name: 'Krakatoa', kind: 'water', terrain: ['ocean'], set: 'ocean', art: 'volcano', f: 0, p: 2, t: 2, cult: 2, desc: 'A smoking volcanic island in the strait between two seas.', pow: { adj: { p: 1 }, erupt: 1 }, power: '+1 shield on tiles next to it. Sometimes erupts: nearby units are hurt, but the ash makes nearby cities\u2019 fields rich for a while.', earth: { small: [67, 29], large: [125, 57] } },
    reef: { name: 'Great Barrier Reef', kind: 'water', terrain: ['ocean'], set: 'ocean', art: 'reef', f: 2, p: 0, t: 2, cult: 2, desc: 'The largest living structure on Earth, teeming with life.', pow: { adj: { f: 1, t: 1 }, city: { sciPct: 0.15 } }, power: '+1 food and +1 trade on tiles next to it, and +15% science in its city.', earth: { small: [77, 31], large: [145, 62] } },
    halong: { name: 'Ha Long Bay', kind: 'water', terrain: ['ocean'], set: 'ocean', art: 'karst', f: 1, p: 0, t: 3, cult: 2, desc: 'Thousands of limestone pillars rising from emerald water.', pow: { adj: { t: 1 }, city: { gold: 4 } }, power: '+1 trade on tiles next to it, and visitors bring its city +4 gold a turn.', earth: { small: [69, 22], large: [127, 43] } },
    galapagos: { name: 'Galápagos Islands', kind: 'water', terrain: ['ocean'], set: 'ocean', art: 'islets', f: 1, p: 1, t: 2, cult: 2, desc: 'Remote islands whose strange creatures changed how we see life.', pow: { city: { sciPct: 0.3 } }, power: '+30% science in its city.', earth: { small: [22, 28], large: [34, 55] } },
    uluru: { name: 'Uluru', kind: 'land', terrain: ['desert',  'plains'], set: 'desert', art: 'mesa', f: 1, p: 1, t: 2, cult: 3, desc: 'A great red monolith, sacred for tens of thousands of years.', pow: { city: { faith: 3 }, near: { faith: 1, r: 6 } }, power: '+3 faith in its city, and +1 faith in each of your cities within 6 tiles.', earth: { small: [74, 33], large: [138, 66] } },
    canyon: { name: 'Grand Canyon', kind: 'land', terrain: ['desert',  'plains',  'hills'], set: 'desert', art: 'canyon', f: 0, p: 1, t: 2, cult: 3, desc: 'A mile-deep gorge carved through two billion years of rock.', pow: { city: { gold: 5, content: 1 } }, power: 'Visitors bring its city +5 gold a turn, and +1 content citizen there.', earth: { small: [16, 18], large: [22, 34] } },
    victoria: { name: 'Victoria Falls', kind: 'land', terrain: ['grass',  'plains',  'jungle',  'forest'], set: 'grass', art: 'falls', f: 2, p: 0, t: 2, cult: 2, desc: '"The smoke that thunders": a curtain of falling water a mile wide.', pow: { adj: { p: 1 }, city: { wonderPct: 0.25 } }, power: '+1 shield on tiles next to it, and +25% production on wonders in its city.', earth: { small: [48, 33], large: [87, 63] } },
    iguazu: { name: 'Iguazu Falls', kind: 'land', terrain: ['jungle',  'grass',  'forest',  'plains'], set: 'jungle', art: 'falls', f: 2, p: 0, t: 2, cult: 2, desc: 'Hundreds of waterfalls in a horseshoe of rainforest.', pow: { adj: { f: 1, t: 1 } }, power: '+1 food and +1 trade on every tile next to it.', earth: { small: [29, 33], large: [49, 66] } },
    causeway: { name: 'Giant’s Causeway', kind: 'land', terrain: ['grass',  'hills',  'plains'], set: 'hills', art: 'columns', f: 0, p: 2, t: 1, cult: 2, desc: 'Forty thousand basalt columns stepping into the sea.', pow: { adj: { p: 1 }, city: { prodPct: 0.1 } }, power: '+1 shield on tiles next to it, and +10% production in its city.', earth: { small: [41, 12], large: [71, 20] } },
    baikal: { name: 'Lake Baikal', kind: 'land', terrain: ['tundra', 'forest', 'grass', 'plains'], set: 'grass', art: 'lake', f: 3, p: 0, t: 2, cult: 2, desc: 'The deepest and oldest lake on Earth, holding a fifth of its fresh water.', pow: { adj: { f: 1 }, city: { content: 1 } }, power: '+1 food on every tile next to it, and +1 content citizen in its city.', earth: { small: [68, 12], large: [126, 24] } },
    uyuni: { name: 'Salar de Uyuni', kind: 'land', terrain: ['desert', 'plains'], set: 'desert', art: 'saltflat', f: 0, p: 1, t: 3, cult: 2, desc: 'The largest salt flat in the world, a mirror for the sky after rain.', pow: { city: { gold: 4, sciPct: 0.1 } }, power: 'Its city gets +4 gold a turn and +10% science.', earth: { small: [26, 33], large: [43, 64] } },
    zhangjiajie: { name: 'Zhangjiajie', kind: 'land', terrain: ['hills', 'mountains', 'forest'], set: 'hills', art: 'karst', f: 1, p: 1, t: 2, cult: 3, desc: 'Sandstone pillars rising out of the forest mist.', pow: { adj: { t: 1 }, city: { faith: 2 } }, power: '+1 trade on tiles next to it, and +2 faith in its city.', earth: { small: [69, 19], large: [127, 37] } },
    halfdome: { name: 'Half Dome', kind: 'land', terrain: ['mountains'], set: 'mountains', art: 'horn', f: 0, p: 2, t: 1, cult: 2, desc: 'A granite dome sheared in half above a glacier-carved valley.', pow: { adj: { p: 1 }, near: { content: 1, r: 6 } }, power: '+1 shield on tiles next to it, and +1 content citizen in each of your cities within 6 tiles.', earth: { small: [16, 17], large: [22, 31] } },
    deadsea: { name: 'Dead Sea', kind: 'land', terrain: ['desert', 'plains', 'hills'], set: 'desert', art: 'lake', f: 0, p: 1, t: 2, cult: 2, desc: 'The lowest place on dry land, a sea so salty that no one can sink in it.', pow: { heal: 1, city: { gold: 2 } }, power: 'Units in its city or next to it heal completely each turn, and its city gets +2 gold.', earth: { small: [51, 19], large: [92, 36] } },
    roraima: { name: 'Mount Roraima', kind: 'land', terrain: ['mountains', 'hills', 'jungle', 'forest'], set: 'jungle', art: 'mesa', f: 1, p: 2, t: 1, cult: 3, desc: 'A flat-topped mountain with sheer cliffs and a lost world of plants on its summit.', pow: { adj: { f: 1 }, city: { sciPct: 0.15 } }, power: '+1 food on tiles next to it, and +15% science in its city.', earth: { small: [27, 27], large: [44, 52] } },
    chocolate: { name: 'Chocolate Hills', kind: 'land', terrain: ['hills', 'grass', 'plains'], set: 'hills', art: 'mounds', f: 1, p: 1, t: 1, cult: 2, desc: 'More than a thousand rounded hills that turn brown in the dry season.', pow: { adj: { f: 1, p: 1 } }, power: '+1 food and +1 shield on every tile next to it.', earth: { small: [71, 24], large: [134, 50] } },
    eyesahara: { name: 'Eye of the Sahara', kind: 'land', terrain: ['desert'], set: 'desert', art: 'eye', f: 0, p: 1, t: 2, cult: 2, desc: 'A great ring of rock in the desert, best seen from space.', pow: { city: { faith: 2, sciPct: 0.1 } }, power: '+2 faith and +10% science in its city.', earth: { small: [40, 21], large: [68, 41] } },
    pamukkale: { name: 'Pamukkale', kind: 'land', terrain: ['hills',  'plains',  'grass'], set: 'hills', art: 'terraces', f: 1, p: 0, t: 2, cult: 2, desc: 'Terraces of white travertine filled with warm blue pools.', pow: { heal: 1, city: { content: 1 } }, power: 'Units in its city or next to it heal completely each turn, and +1 content citizen in its city.', earth: { small: [50, 18], large: [92, 35] } }
  },
  NW_COUNT: { small: 3, standard: 5, large: 7, huge: 9, gigantic: 11, colossal: 13, titanic: 15 }, NW_EARTH: { small: 11, large: 19 },
  NW_FIND: { first: 60, perEra: 25, later: 15 },
  /* Religion. Faith comes from temples, cathedrals, religious wonders, natural wonders inside your borders and holy cities.
     pantheon = faith for a pantheon belief (one nation per pantheon). prophet = faith for the first Great Prophet; each
     later one costs `growth` times more. At most `maxFor(nations)` religions can be founded. Each turn every city that
     follows a religion presses it on cities within `range` tiles (holy cities press harder, trade routes too); pressure
     fades by `decay` a turn, and a city converts when a religion's pressure passes `convert` and beats its current one. */
  RELIGION: {
    pantheon: 25, prophet: 60, growth: 1.5, missionary: 45, missionaryEra: 15, range: 10, holyPress: 3, routePress: 2, homePress: 4,
    festival: 200, festivalEra: 50, festivalTurns: 5, festivalEvery: 30,
    decay: 0.92, convert: 25, spreadMissionary: 90, spreadProphet: 170, holyFaith: 2, nwFaith: 1,
    maxFor: function (n) { return Math.max(2, Math.min(8, Math.floor(n / 2) + 1)); },
    NAMES: [
      { name: 'Buddhism', glyph: 'wheel', color: '#e3a13b' }, { name: 'Christianity', glyph: 'cross', color: '#5b8fd9' },
      { name: 'Hinduism', glyph: 'lotus', color: '#e06c8a' }, { name: 'Islam', glyph: 'crescent', color: '#3fa86a' },
      { name: 'Judaism', glyph: 'star', color: '#6d7fd8' }, { name: 'Shinto', glyph: 'torii', color: '#d24b3e' },
      { name: 'Taoism', glyph: 'taiji', color: '#9a9a9a' }, { name: 'Zoroastrianism', glyph: 'flame', color: '#e07a2e' }
    ],
    /* the faith a computer nation would most like to found, if it is still free */
    PREFER: { Romans: 'Christianity', English: 'Christianity', French: 'Christianity', Spanish: 'Christianity', Germans: 'Christianity', Russians: 'Christianity',
              Americans: 'Christianity', Ethiopians: 'Christianity', Arabs: 'Islam', Ottomans: 'Islam', Malians: 'Islam', Persians: 'Zoroastrianism',
              Indians: 'Hinduism', Chinese: 'Taoism', Japanese: 'Shinto', Koreans: 'Buddhism', Mongols: 'Buddhism' },
    PANTHEONS: {
      sun:        { name: 'Sun God',              desc: '+1 food in every city.', fx: { cityF: 1 } },
      craftsmen:  { name: 'God of Craftsmen',     desc: '+1 shield in every city.', fx: { cityP: 1 } },
      sea:        { name: 'God of the Sea',       desc: '+1 food and +1 shield in coastal cities.', fx: { coastF: 1, coastP: 1 } },
      war:        { name: 'God of War',           desc: 'Earn 4 faith for every enemy unit your units defeat.', fx: { warFaith: 4 } },
      messenger:  { name: 'Messenger of the Gods', desc: '+1 trade in every city.', fx: { cityT: 1 } },
      oral:       { name: 'Oral Tradition',       desc: '+1 culture in every city.', fx: { cityCul: 1 } },
      festivals:  { name: 'Goddess of Festivals', desc: 'One more content citizen in every city.', fx: { content: 1 } },
      peaks:      { name: 'Sacred Peaks',         desc: '+2 faith from each natural wonder in your borders, +1 from each city beside mountains.', fx: { nwFaith: 2, peakFaith: 1 } },
      monuments:  { name: 'Monument to the Gods', desc: '+15% production on wonders.', fx: { wonderProd: 0.15 } },
      ancestors:  { name: 'Ancestor Worship',     desc: '+1 faith from every Temple.', fx: { templeFaith: 1 } },
      harvest:    { name: 'Goddess of the Harvest', desc: '+1 food in every coastal city and +1 trade in every city.', fx: { coastF: 1, cityT: 1 } },
      healing:    { name: 'Goddess of Healing',   desc: 'Your units heal 1 more a turn.', fx: { healPlus: 1 } },
      hunt:       { name: 'God of the Hunt',      desc: 'Land units attack with +5% strength, and new land units are veterans.', fx: { attackMul: 0.05, landVet: 1 } },
      wisdom:     { name: 'God of Wisdom',        desc: '+5% science.', fx: { sciMul: 0.05 } },
      hearth:     { name: 'Spirits of the Hearth', desc: 'Settlers and workers cost 15% less.', fx: { settlerCost: 0.85, workerCost: 0.85 } },
      stars:      { name: 'Star Lore',            desc: 'Every unit sees one tile further.', fx: { sight: 1 } }
    },
    /* founder beliefs: only the founding nation benefits, by how far its religion has spread */
    FOUNDER: {
      tithe:      { name: 'Tithe',                desc: '+1 gold for every city that follows your religion.' },
      pilgrimage: { name: 'Pilgrimage',           desc: '+2 faith for every foreign city that follows your religion.' },
      interfaith: { name: 'Interfaith Dialogue',  desc: '+2 science for every foreign city that follows your religion.' },
      worldchurch:{ name: 'World Church',         desc: '+1 culture for every city that follows your religion.' },
      holyland:   { name: 'Holy Land',            desc: '+1 faith for every city that follows your religion.' },
      scripture:  { name: 'Holy Scripture',       desc: '+1 science for every city that follows your religion.' },
      council:    { name: 'Church Councils',      desc: 'Every city that follows your religion is one point more loyal to you each turn.' },
      papal:      { name: 'Papal Primacy',        desc: 'Your influence with city-states that follow your religion never slips below 20.' }
    },
    /* follower beliefs: every city that follows the religion benefits, whoever owns it */
    FOLLOWER: {
      feed:       { name: 'Feed the World',       desc: '+2 food in each city following this religion.' },
      guruship:   { name: 'Guruship',             desc: '+2 shields in each city following this religion.' },
      zakat:      { name: 'Charitable Giving',    desc: '+2 gold in each city following this religion.' },
      monastic:   { name: 'Monasteries',          desc: '+2 science in each city following this religion.' },
      choral:     { name: 'Choral Music',         desc: '+2 culture in each city following this religion.' },
      ascetic:    { name: 'Asceticism',           desc: 'One more content citizen in each city following this religion.' },
      hospitals:  { name: 'Hospitals',            desc: 'Units in each city following this religion heal completely each turn.' },
      almshouses: { name: 'Almshouses',           desc: '+1 food and +1 gold in each city following this religion.' },
      scriptoria: { name: 'Scriptoria',           desc: '+1 science and +1 culture in each city following this religion.' },
      holywar:    { name: 'Holy Warriors',        desc: 'Land units built in cities following this religion are veterans.' }
    }
  },
  /* Random events: chance per nation per turn by setting. Disasters, good fortune and a few choices. */
  /* Ages. The world moves into a new age when the world era rises (but no sooner than `minLen` turns and no later
     than `maxLen` turns after the last one; both scale with game length). Historic moments earn era score during an age;
     at its end a nation whose score is below the dark threshold enters a Dark Age, at or above the golden threshold
     a Golden Age, and a nation that climbs from a Dark Age straight to golden gets a Heroic Age.
     dark[n] is the dark threshold of the n-th age (the last value repeats), golden = dark + gap[n]; both rise by `after`
     for every golden age a nation has had, and fall by `afterDark` while it is in a dark one. */
  AGES: {
    minLen: 35, maxLen: 80, dark: [8, 20, 15, 15, 15, 16, 17], gap: [12, 16, 12, 12, 12, 12, 12], after: 4, afterDark: -2,
    KINDS: {
      normal: { name: 'Normal Age', color: '#c9c4b5', desc: 'Pick one dedication; it earns extra era score.' },
      golden: { name: 'Golden Age', color: '#f0c040', desc: '+1 content citizen in every city, +10% culture, and +50% loyalty pressure from your cities. Pick one dedication: you get its golden bonus as well as the extra era score.', fx: { content: 1, cultureMul: 0.1 } },
      heroic: { name: 'Heroic Age', color: '#ffd76a', desc: 'A comeback from a dark age: everything a golden age gives, with three dedications instead of one.', fx: { content: 1, cultureMul: 0.1 } },
      dark: { name: 'Dark Age', color: '#8a7fb0', desc: '−1 content citizen in every city but the capital, and your cities exert only half their usual loyalty pressure. Pick a dedication and one Dark Age policy: a strong bonus at a price.', fx: { darkContent: 1 } }
    },
    /* score: extra era score for these moments; golden: the bonus while in a golden or heroic age */
    DEDICATIONS: {
      monumentality: { name: 'Monumentality', score: { city: 1 }, scoreDesc: '+1 era score for each city you found.', golden: 'Settlers and workers cost 30% less.', fx: { settlerCost: 0.7, workerCost: 0.7 } },
      inquiry: { name: 'Free Inquiry', score: { tech: 1 }, scoreDesc: '+1 era score for each technology of the current world era or later (up to 10 an age).', golden: '+10% science.', fx: { sciMul: 0.1 } },
      pen: { name: 'Pen, Brush and Voice', score: { great: 2, wonder: 1 }, scoreDesc: '+2 era score for each Great Person, +1 more for each wonder.', golden: '+2 culture in every city.', fx: { cityCul: 2 } },
      arms: { name: 'To Arms!', score: { kill: 1 }, scoreDesc: '+1 era score for each enemy unit you defeat (up to 10 an age).', golden: 'Your units attack with +15% strength.', fx: { attackMul: 0.15 } },
      coinage: { name: 'Reform the Coinage', score: { route: 1, quest: 1 }, scoreDesc: '+1 more era score for each trade route you open, +1 for each city-state quest.', golden: '+2 trade on every trade route.', fx: { routeBonus: 2 } },
      evangel: { name: 'Exodus of the Evangelists', score: { convert: 1 }, scoreDesc: '+1 era score for each city that converts to your religion (up to 10 an age).', golden: '+1 faith in every city and missionaries cost half.', fx: { cityFaith: 1, missionaryCost: 0.5 } }
    },
    DARK: {
      isolation: { name: 'Isolationism', desc: '+1 food and +1 shield in every city, but trade routes earn half.', fx: { cityF: 1, cityP: 1, tradeMul: -0.5 } },
      barons: { name: 'Robber Barons', desc: '+25% gold and +10% production, but −1 content citizen everywhere.', fx: { goldMul: 0.25, prodMul: 0.1, content: -1 } },
      valour: { name: 'Twilight Valour', desc: 'Your units attack with +20% strength, but every city makes 1 less trade.', fx: { attackMul: 0.2, cityT: -1 } },
      monastic: { name: 'Monasticism', desc: '+25% science, but culture is halved.', fx: { sciMul: 0.25, cultureMul: -0.5 } }
    },
    /* base era score for historic moments; first = extra for the first nation in the world to do it */
    MOMENTS: { city: 1, colony: 2, wonder: 4, nw: 1, nwFirst: 2, contact: 1, camp: 2, great: 2, pantheon: 1, religion: 3, enhance: 2,
               era: 1, eraFirst: 3, gov: 2, capture: 2, csAlly: 1, size10: 1, size20: 2, firstRoute: 1, route: 1, culture: 1, alliance: 1, liberate: 4, congress: 1 },
    /* the most moments of these kinds that count in one age */
    caps: { kill: 10, convert: 10, tech: 10, route: 4, quest: 5, size10: 3, size20: 2, contact: 4, capture: 5, camp: 4, great: 5, csAlly: 4, culture: 3, alliance: 2 }
  },
  /* World Congress emergencies. When a nation takes another's capital or holy city, or grows too far ahead of the world
     (score over `lead` x the next nation's and over `share` of the world's), the Congress calls an emergency against it.
     Every other nation chooses to join. Members fight the target with +`bonus` strength and their wars on it are justified.
     They win if, within `turns`, the city is taken back (a military emergency) or any city is taken from the target
     (hegemony). Winners each get `reward`; if they fail, the target gets `targetReward`. */
  EMERGENCIES: { turns: 30, cooldown: 40, bonus: 0.15, lead: 1.5, share: 0.3, minTurn: 120, every: 10,
                 reward: { es: 4, gold: 100, goldEra: 50 }, targetReward: { es: 6, gold: 150 },
                 KINDS: { conquest: { name: 'Military Emergency' }, hegemony: { name: 'Hegemony Emergency' } } },
  /* World Congress competitions: every `every` turns (scaled to game length) the nations compete for `turns` turns.
     The winner gets `es1` era score and gold, the runner-up `es2`. metric: culture, science, production or tourism made. */
  COMPETITIONS: { every: 50, turns: 20, es1: 4, es2: 2, gold: 80, goldEra: 40,
                  KINDS: { games: { name: 'World Games', metric: 'cul', unit: 'culture', desc: 'Which nation can create the most culture?' },
                           expo: { name: 'Scientific Exposition', metric: 'sci', unit: 'science', desc: 'Which nation can make the most science?' },
                           fair: { name: 'World\u2019s Fair', metric: 'prod', unit: 'shields', desc: 'Which nation can produce the most?' },
                           tour: { name: 'Grand Tour', metric: 'tour', unit: 'tourism', desc: 'Which nation can draw the most visitors?', minEra: 3 } } },
  /* Leader agendas. Every leader follows a historical agenda (below, under AGENDA_OF) and a hidden one picked at random;
     the hidden one is revealed once you have an embassy with them or have known them for `reveal` turns.
     Agendas add to (or take from) a leader's opinion of you, up to `max` each. */
  AGENDA_REVEAL: 50,
  AGENDAS: {
    army: { name: 'Respects Strength', like: 'has a strong army', dislike: 'has a weak army', desc: 'Likes nations with strong armies; scorns weak ones.' },
    peace: { name: 'Peacekeeper', like: 'keeps the peace', dislike: 'is a warmonger', desc: 'Likes nations that have not started wars; hates warmongers.' },
    wonders: { name: 'Wonder Envy', like: 'builds no wonders', dislike: 'builds more wonders than they do', desc: 'Dislikes nations that build more wonders than they do.' },
    scholar: { name: 'Scholar', like: 'is advanced in learning', dislike: 'lags in learning', desc: 'Likes nations with at least as many technologies; looks down on backward ones.' },
    culture: { name: 'Patron of Culture', like: 'has a rich culture', dislike: 'has little culture', desc: 'Likes nations with a rich culture; scorns those with little.' },
    zealot: { name: 'Zealot', like: 'follows the same faith', dislike: 'follows another faith', desc: 'Likes nations that follow their religion; dislikes those that follow another.' },
    territory: { name: 'Territorial', like: 'keeps its distance', dislike: 'has settled too close', desc: 'Hates nations that settle near their cities.' },
    merchant: { name: 'Merchant', like: 'trades with them', dislike: 'has no trade with them', desc: 'Likes nations that trade with them (trade routes, resources).' },
    patron: { name: 'City-State Patron', like: 'leaves the city-states alone', dislike: 'competes for city-states', desc: 'Dislikes nations allied with city-states.' },
    navy: { name: 'Sea Power', like: 'has no great navy', dislike: 'has a bigger navy', desc: 'Dislikes nations with a bigger navy than theirs.' },
    loyal: { name: 'Steadfast', like: 'is a long-standing friend', dislike: 'has betrayed them', desc: 'Values long friendships and alliances; never forgives betrayal.' },
    wide: { name: 'Envy of Empire', like: 'has a smaller empire', dislike: 'has more cities than they do', desc: 'Dislikes nations with more cities than theirs.' }
  },
  AGENDA_MAX: 12,
  AGENDA_OF: {
    Romans: ['wide', 'Optimus Princeps'], Egyptians: ['wonders', 'Eternal Monuments'], Chinese: ['scholar', 'Mandate of Heaven'], Persians: ['loyal', 'Oath of the King of Kings'],
    Malians: ['merchant', 'Sahel Merchants'], English: ['navy', 'Rule the Waves'], Japanese: ['culture', 'Way of the Brush'], Aztecs: ['army', 'Flower Wars'],
    Greeks: ['patron', 'Delian League'], Mongols: ['army', 'Khan of Khans'], Vikings: ['navy', 'Sea Kings'], Zulus: ['army', 'Iron Discipline'],
    Ottomans: ['territory', 'Sublime Porte'], Russians: ['wide', 'Mother Russia'], Incas: ['merchant', 'Royal Roads'], Arabs: ['zealot', 'Ayyubid Dynasty'],
    French: ['culture', 'Grand Tour'], Germans: ['patron', 'Iron Crown'], Spanish: ['zealot', 'Counter-Reformer'], Indians: ['peace', 'Peacekeeper'],
    Koreans: ['scholar', 'Seowon Scholars'], Babylonians: ['wonders', 'Ziggurat Builders'], Americans: ['peace', 'Big Stick Policy'], Ethiopians: ['loyal', 'Solomonic Dynasty'],
    Dutch: ['merchant', 'Golden Age of Trade'], Portuguese: ['navy', 'Navigators'], Polish: ['loyal', 'Commonwealth'], Byzantines: ['zealot', 'Second Rome'],
    Khmer: ['wonders', 'Temple Builders'], Celts: ['army', 'Warrior Queen'],
    Maya: ['scholar', 'Keepers of the Count'], Carthaginians: ['merchant', 'Queen of the Sea Lanes'], Vietnamese: ['territory', 'Unbowed'], Polynesians: ['navy', 'Children of the Sea'],
    Swahili: ['merchant', 'Lords of the Monsoon'], Hungarians: ['patron', 'The Raven King'], Swedes: ['scholar', 'Patron of Learning'], Mapuche: ['army', 'Never Conquered'],
    Hittites: ['territory', 'Great Kingdom'], Venetians: ['merchant', 'Most Serene'], Kush: ['army', 'Candace of Kush'], Brazilians: ['culture', 'Carnival Spirit']
  },
  /* Grievances: wrongs a nation remembers. They lower its opinion (by half their value, up to 40) and fade each turn
     (`decay` of the total, at least 1; slower at war). Third parties who see it happen think worse of the wrongdoer too
     (`witness`, more if they are friends of the victim). A war on a nation that has wronged you is justified. */
  GRIEVANCE: { war: 40, capture: 25, captureCapital: 40, raze: 40, breakAlliance: 25, preach: 3, steal: 10, tribute: 8, bullyAlly: 10, nearCity: 6,
               decay: 0.025, warDecay: 0.4, witness: 0.25, friendWitness: 0.5, cap: 40, justify: 25 },
  /* Leader personalities, 1-10: war, expand, wonder, science, faith, trade, navy, loyal. Each game adds or takes up to 2. */
  FLAVORS: ['war', 'expand', 'wonder', 'science', 'faith', 'trade', 'navy', 'loyal'],
  FLAVOR_NAMES: { war: 'Warlike', expand: 'Expansionist', wonder: 'Builder', science: 'Scholarly', faith: 'Devout', trade: 'Mercantile', navy: 'Seafaring', loyal: 'Steadfast', peace: 'Peaceful' },
  PERSONALITY: {
    Romans: [7, 9, 6, 5, 4, 6, 4, 5], Egyptians: [4, 5, 10, 5, 7, 6, 3, 6], Chinese: [4, 6, 8, 8, 3, 5, 3, 6], Persians: [6, 6, 6, 5, 4, 7, 3, 7],
    Malians: [3, 6, 5, 4, 7, 10, 2, 6], English: [5, 7, 5, 6, 4, 8, 10, 5], Japanese: [8, 5, 4, 6, 6, 4, 6, 8], Aztecs: [9, 6, 4, 3, 8, 3, 2, 3],
    Greeks: [3, 5, 6, 9, 5, 6, 6, 7], Mongols: [10, 8, 2, 3, 3, 5, 1, 4], Vikings: [8, 6, 3, 3, 5, 5, 9, 4], Zulus: [10, 6, 2, 3, 3, 3, 1, 5],
    Ottomans: [7, 6, 6, 5, 6, 6, 6, 5], Russians: [6, 9, 5, 6, 5, 4, 3, 4], Incas: [4, 8, 7, 4, 6, 5, 1, 6], Arabs: [5, 6, 5, 8, 9, 7, 4, 5],
    French: [5, 6, 9, 6, 5, 6, 6, 5], Germans: [7, 6, 5, 8, 4, 6, 4, 4], Spanish: [6, 7, 5, 4, 10, 6, 7, 4], Indians: [2, 7, 5, 5, 8, 5, 3, 8],
    Koreans: [3, 5, 5, 10, 5, 5, 5, 6], Babylonians: [5, 5, 6, 9, 5, 5, 3, 5], Americans: [5, 8, 5, 7, 4, 8, 6, 5], Ethiopians: [4, 5, 5, 5, 9, 6, 2, 8],
    Dutch: [4, 6, 5, 7, 4, 10, 9, 5], Portuguese: [4, 7, 5, 5, 6, 9, 10, 5], Polish: [6, 7, 5, 5, 7, 5, 2, 7], Byzantines: [6, 6, 7, 5, 9, 7, 5, 5],
    Khmer: [4, 6, 9, 5, 8, 4, 2, 6], Celts: [8, 6, 3, 3, 7, 4, 3, 6],
    Maya: [6, 6, 7, 8, 8, 4, 2, 5], Carthaginians: [5, 7, 5, 5, 5, 9, 9, 5], Vietnamese: [7, 6, 5, 5, 5, 5, 4, 8], Polynesians: [4, 8, 4, 4, 6, 5, 10, 6],
    Swahili: [3, 6, 6, 5, 6, 10, 8, 6], Hungarians: [7, 6, 6, 6, 5, 5, 2, 6], Swedes: [5, 6, 5, 8, 4, 6, 6, 6], Mapuche: [8, 5, 3, 3, 6, 4, 2, 8],
    Hittites: [8, 7, 5, 5, 5, 5, 2, 6], Venetians: [4, 4, 6, 6, 5, 10, 8, 5], Kush: [7, 6, 7, 4, 6, 6, 1, 7], Brazilians: [3, 7, 6, 5, 6, 7, 5, 5]
  },
  /* The World Congress opens when the first nation reaches the Medieval era and meets every `every` turns (scaled to game
     length). Each session votes on two resolutions; they last until the next session. Every nation has 1 delegate, plus
     1 for each city-state it is the ally of and 1 while in a golden or heroic age. A resolution passes with more yes than no. */
  CONGRESS: {
    era: 2, every: 30,
    RESOLUTIONS: {
      luxban: { name: 'Luxury Ban', target: 'lux', desc: 'No nation gets contentment from {T}.' },
      embargo: { name: 'Trade Embargo', target: 'civ', desc: 'Trade routes with the {T} earn nothing, and no one may trade technologies or resources with them.' },
      condemn: { name: 'Condemnation', target: 'civ', desc: 'The world condemns the {T}: every nation thinks less of them, and a war on them is justified.' },
      worldrel: { name: 'World Religion', target: 'rel', desc: '{T} is the world religion: its cities make +1 faith, and its founder gets +1 content citizen in every city.', minEra: 1 },
      arms: { name: 'Arms Control', desc: 'Military units cost 25% more for every nation.', fx: { unitCost: 1.25 } },
      patronage: { name: 'Patronage of the Arts', desc: 'Great People come 25% faster for every nation.', fx: { gpMul: 0.25 } },
      science: { name: 'Scientific Exchange', desc: '+10% science for every nation.', fx: { sciMul: 0.1 } },
      heritage: { name: 'World Heritage', desc: 'Natural wonders and world wonders give double culture.', fx: { heritage: 1 } },
      urban: { name: 'Urban Development', desc: '+1 food in every city.', fx: { cityF: 1 } },
      mercs: { name: 'Mercenary Companies', desc: 'Upgrading units costs half, and buying units costs 20% less.', fx: { upgradeCost: 0.5, buyUnitDisc: 0.2 } },
      nonprolif: { name: 'Nuclear Non-Proliferation', desc: 'No nation may build or launch Nuclear Missiles.', fx: { noNukes: 1 }, minEra: 5 },
      seas: { name: 'Freedom of the Seas', desc: '+1 trade in every coastal city, and ships get +1 move.', fx: { coastT: 1, shipMoves: 1 }, minEra: 2 },
      ceasefire: { name: 'Global Ceasefire', desc: 'No nation may start a new war without cause; one that does is condemned by every other nation.', minEra: 3 },
      relief: { name: 'World Relief Fund', desc: 'Every turn, the three richest nations each pay 2 gold, shared among the three poorest.', minEra: 3 },
      climate: { name: 'Climate Accord', desc: 'Pollution is halved, but every nation gets 5% less production.', fx: { cleanAir: 0.5, prodMul: -0.05 }, minEra: 4 }
    }
  },
  EVENTS: { chance: { few: 1 / 55, normal: 1 / 28, many: 1 / 15 }, start: 15 },
  CITY_STATES: [
    { name: 'Nan Madol', type: 'maritime', leader: 'the Saudeleur', style: 'tropical', color: '#3a9ab8', bonus: '+1 food and +1 shield in every coastal city.', fx: { coastF: 1, coastP: 1 }, earth: { small: [1, 27], large: [150, 50] } },
    { name: 'Muscat', type: 'maritime', leader: 'the Imam', style: 'babylonian', color: '#4a8ac0', bonus: 'Your ships get +1 move.', fx: { shipMoves: 1 }, earth: { small: [57, 20], large: [104, 39] } },
    { name: 'Bukhara', type: 'mercantile', leader: 'the Emir', style: 'babylonian', color: '#c8a03a', lux: 'silk', bonus: 'Each of your trade routes earns +1 trade.', fx: { routeBonus: 1 }, earth: { small: [58, 16], large: [105, 31] } },
    { name: 'Mohenjo-daro', type: 'mercantile', leader: 'the Priest-King', style: 'babylonian', color: '#c89a5a', lux: 'gems', bonus: '+5% gold and +1 food in every city.', fx: { goldMul: 0.05, cityF: 1 }, earth: { small: [58, 19], large: [107, 38] } },
    { name: 'Kandy', type: 'cultured', leader: 'the King of Kandy', style: 'asian', color: '#b85ab0', bonus: '+1 faith and +1 culture in every city.', fx: { cityFaith: 1, cityCul: 1 }, earth: { small: [61, 25], large: [112, 48] } },
    { name: 'Ife', type: 'cultured', leader: 'the Ooni', style: 'tropical', color: '#a85a9a', bonus: 'Great people come 10% faster.', fx: { gpMul: 0.1 }, earth: { small: [43, 25], large: [77, 49] } },
    { name: 'Vilnius', type: 'militaristic', leader: 'the Grand Duke', style: 'celtic', color: '#a83a3a', bonus: 'Land units get +10% defence in your territory.', fx: { homeDef: 0.1 }, earth: { small: [49, 11], large: [87, 23] } },
    { name: 'Tiwanaku', type: 'militaristic', leader: 'the High Priest', style: 'tropical', color: '#b8483a', bonus: 'New land units are veterans.', fx: { landVet: 1 } , earth: { small: [26, 32], large: [42, 62] } },
    { name: 'Venice', type: 'maritime', leader: 'the Doge', style: 'classical', color: '#3fa7b5', bonus: 'Each of your trade routes earns +2 trade.', fx: { routeBonus: 2 }, earth: { small: [46, 15], large: [81, 29] } },
    { name: 'Sidon', type: 'maritime', leader: 'the King of Sidon', style: 'babylonian', color: '#2f86a6', bonus: '+1 shield in every coastal city.', fx: { coastP: 1 }, earth: { small: [50, 18], large: [92, 37] } },
    { name: 'Ragusa', type: 'maritime', leader: 'the Rector', style: 'classical', color: '#5fc0c8', bonus: '+2 trade in every coastal city.', fx: { coastT: 2 }, earth: { small: [48, 16], large: [85, 30] } },
    { name: 'Zanzibar', type: 'maritime', leader: 'the Sultan', style: 'tropical', color: '#2b6f8f', bonus: '+1 food in every coastal city.', fx: { coastF: 1 }, earth: { small: [51, 29], large: [94, 56] } },
    { name: 'Brunei', type: 'maritime', leader: 'the Sultan', style: 'asian', color: '#4bb3a0', bonus: 'Your ships get +1 move.', fx: { shipMoves: 1 }, earth: { small: [69, 26], large: [129, 52] } },
    { name: 'Valletta', type: 'maritime', leader: 'the Grand Master', style: 'classical', color: '#6aa8d8', bonus: 'Your new ships are veterans.', fx: { shipVet: 1 }, earth: { small: [46, 18], large: [82, 35] } },
    { name: 'Carthage', type: 'mercantile', leader: 'the Suffete', style: 'babylonian', color: '#d4a017', lux: 'wine', bonus: '+1 trade in every city.', fx: { cityT: 1 }, earth: { small: [43, 19], large: [79, 34] } },
    { name: 'Lübeck', type: 'mercantile', leader: 'the Burgomaster', style: 'celtic', color: '#b8860b', lux: 'furs', bonus: '+10% gold.', fx: { goldMul: 0.1 }, earth: { small: [46, 13], large: [81, 24] } },
    { name: 'Malacca', type: 'mercantile', leader: 'the Sultan', style: 'asian', color: '#e0b84a', lux: 'silk', bonus: 'Caravans cost half.', fx: { caravanCost: 0.5 }, earth: { small: [68, 27], large: [125, 53] } },
    { name: 'Kilwa', type: 'mercantile', leader: 'the Sultan', style: 'tropical', color: '#c9962e', lux: 'gold', bonus: 'Buying things costs 20% less.', fx: { buyDisc: 0.2 }, earth: { small: [51, 30], large: [93, 60] } },
    { name: 'Hormuz', type: 'mercantile', leader: 'the Malik', style: 'babylonian', color: '#a87f2a', lux: 'gems', bonus: '+25% luxuries.', fx: { luxMul: 0.25 }, earth: { small: [57, 19], large: [103, 38] } },
    { name: 'Calicut', type: 'mercantile', leader: 'the Zamorin', style: 'asian', color: '#e3c06a', lux: 'spices', bonus: '+25% trade from trade routes.', fx: { tradeMul: 0.25 }, earth: { small: [60, 25], large: [111, 49] } },
    { name: 'Geneva', type: 'cultured', leader: 'the Syndics', style: 'celtic', color: '#9b5fc0', bonus: '+10% science.', fx: { sciMul: 0.1 }, earth: { small: [44, 15], large: [78, 28] } },
    { name: 'Samarkand', type: 'cultured', leader: 'the Emir', style: 'babylonian', color: '#b57ad6', bonus: '+1 culture in every city.', fx: { cityCul: 1 }, earth: { small: [59, 15], large: [107, 32] } },
    { name: 'Angkor', type: 'cultured', leader: 'the God-King', style: 'asian', color: '#7d4fa8', bonus: '+15% production on wonders.', fx: { wonderProd: 0.15 }, earth: { small: [66, 23], large: [123, 46] } },
    { name: 'Prague', type: 'cultured', leader: 'the King of Bohemia', style: 'celtic', color: '#c06fb0', bonus: 'Great people come 25% faster.', fx: { gpMul: 0.25 }, earth: { small: [47, 14], large: [83, 26] } },
    { name: 'Lhasa', type: 'cultured', leader: 'the Regent', style: 'asian', color: '#8e6bd1', bonus: 'One more content citizen in every city.', fx: { content: 1 }, earth: { small: [64, 19], large: [119, 38] } },
    { name: 'Cahokia', type: 'cultured', leader: 'the Great Sun', style: 'tropical', color: '#a8549a', bonus: 'Settlers and workers cost a third less.', fx: { settlerCost: 0.67, workerCost: 0.67 }, earth: { small: [21, 17], large: [33, 33] } },
    { name: 'Benin', type: 'militaristic', leader: 'the Oba', style: 'tropical', color: '#b5452f', bonus: 'Your new land units are veterans.', fx: { landVet: 1 }, earth: { small: [44, 27], large: [78, 52] } },
    { name: 'Zimbabwe', type: 'militaristic', leader: 'the Mambo', style: 'tropical', color: '#9c3a3a', bonus: 'City walls cost half.', fx: { cheapWalls: 1 }, earth: { small: [49, 33], large: [89, 64] } },
    { name: 'Kabul', type: 'militaristic', leader: 'the Emir', style: 'babylonian', color: '#c4603a', bonus: 'Your units heal twice as fast.', fx: { healFast: 1 }, earth: { small: [58, 18], large: [108, 36] } },
    { name: 'Tikal', type: 'militaristic', leader: 'the Ajaw', style: 'tropical', color: '#8a3f2a', bonus: '+1 shield in every city.', fx: { cityP: 1 }, earth: { small: [21, 24], large: [33, 46] } },
    { name: 'Quebec', type: 'militaristic', leader: 'the Governor', style: 'european', color: '#d0583f', bonus: 'Units in your cities get +25% defence.', fx: { cityDef: 0.25 }, earth: { small: [26, 15], large: [43, 28] } },
    { name: 'Bagan', type: 'militaristic', leader: 'the King of Pagan', style: 'asian', color: '#a3483a', bonus: '+20% production on military units.', fx: { milProd: 0.2 }, earth: { small: [65, 22], large: [120, 43] } }
  ],
  SPACE: { minS: 4, minC: 2, minM: 1, baseTravel: 20 },
  POLLUTION: { prodFree: 20, warmEvery: 60 },
  /* Climate. Every city emits carbon each turn: `perPol` for each point of its pollution chance, plus `power` with a
     Power Plant and `factory` with a Factory or Manufacturing Plant (the Climate Accord cuts it like pollution); each
     polluted tile adds `polTile`. The world's total sets the climate stage (`stages`: the carbon needed for stages 1-7).
     At the stages in `drought` farmland and forest dry out; at the stages in `flood` the sea rises over coastal lowlands
     of that level (a share `lowland` of flat coastal land is lowland, levels 1 to 3) unless a Flood Barrier protects the
     city's land. Each stage makes floods, droughts, wildfires and storms `evMul` more likely. */
  CLIMATE: { stages: [0, 400, 1200, 2400, 4000, 6200, 9000, 13000], perPol: 0.08, power: 1.5, factory: 0.75, polTile: 0.1, capture: 2.2, recover: 0.85,
             drought: [2, 4, 6], flood: { 3: 1, 5: 2, 7: 3 }, lowland: 0.5, evMul: 0.35,
             names: ['Stable', 'Warming', 'Hotter summers', 'Rising seas', 'Severe weather', 'Coastal flooding', 'Climate crisis', 'Runaway warming'] },

  /* Happiness: the first `base` citizens of a city are content, the rest unhappy.
     Every `empireStep` cities beyond `empireFree` costs one more content citizen. */
  HAPPY: { empireFree: 7, empireStep: 6, martialMax: 2 },

  TERRAIN: {
    ocean:     { name: 'Ocean',     f: 1, p: 0, t: 2, move: 1, def: 1,    water: true },
    grass:     { name: 'Grassland', f: 2, p: 0, t: 1, move: 1, def: 1 },
    plains:    { name: 'Plains',    f: 1, p: 1, t: 1, move: 1, def: 1 },
    desert:    { name: 'Desert',    f: 0, p: 1, t: 0, move: 1, def: 1 },
    tundra:    { name: 'Tundra',    f: 1, p: 0, t: 0, move: 1, def: 1 },
    forest:    { name: 'Forest',    f: 1, p: 2, t: 0, move: 2, def: 1.25 },
    hills:     { name: 'Hills',     f: 1, p: 1, t: 0, move: 2, def: 1.5 },
    mountains: { name: 'Mountains', f: 0, p: 1, t: 0, move: 3, def: 2 },
    jungle:    { name: 'Jungle',    f: 1, p: 0, t: 0, move: 2, def: 1.25 },
    swamp:     { name: 'Swamp',     f: 1, p: 0, t: 0, move: 2, def: 1 },
    glacier:   { name: 'Glacier',   f: 0, p: 0, t: 0, move: 2, def: 1 }
  },
  /* Triremes and Longships cannot enter deep ocean (more than 2 tiles from land). */

  /* Tile improvements built by Workers and Engineers. time = worker-turns. */
  IMPROVE: {
    road:      { name: 'Road', key: 'R', time: { forest: 4, hills: 4, mountains: 6, tundra: 3, jungle: 4, swamp: 4, glacier: 4, _: 2 }, on: ['grass', 'plains', 'desert', 'tundra', 'forest', 'hills', 'mountains', 'jungle', 'swamp', 'glacier'],
                 desc: 'Moves cost a third along roads. +1 trade on grassland, plains and desert.' },
    rail:      { name: 'Railroad', key: 'R', tech: 'railroad', needs: 'road', time: { forest: 6, hills: 6, mountains: 9, jungle: 6, swamp: 6, glacier: 6, _: 3 }, on: ['grass', 'plains', 'desert', 'tundra', 'forest', 'hills', 'mountains', 'jungle', 'swamp', 'glacier'],
                 desc: 'Movement along railroads is free. +1 shield on tiles that already make shields.' },
    farm:      { name: 'Farm', key: 'I', time: { hills: 10, _: 5 }, on: ['grass', 'plains', 'desert', 'tundra', 'hills'],
                 desc: '+1 food. Needs water next to it: ocean, a river, another farm or a city.' },
    resort:    { name: 'Resort', tech: 'railroad', time: { mountains: 10, _: 6 }, on: ['grass', 'plains', 'desert', 'mountains'], desc: 'A beach resort by the sea, or a ski resort on a snowy mountain: +1 trade (+1 more with Flight) and tourism for the city that works it (more with Flight and Mass Media).' },
    tunnel:    { name: 'Tunnel', tech: 'explosives', time: { mountains: 14 }, on: ['mountains'], desc: 'Bore through the mountain: any unit can then cross it, and a road runs through. Needs Explosives.' },
    mine:      { name: 'Mine', key: 'M', time: { hills: 10, mountains: 12, desert: 5, glacier: 10 }, on: ['hills', 'mountains', 'desert', 'glacier'],
                 desc: '+2 shields on hills, +1 on mountains, desert and glacier. Replaces a farm.' },
    clear:     { name: 'Clear land', key: 'O', time: { forest: 6, jungle: 8, swamp: 10 }, on: ['forest', 'jungle', 'swamp'],
                 into: { forest: 'plains', jungle: 'grass', swamp: 'grass' },
                 desc: 'Forest becomes plains; jungle and swamp become grassland.' },
    transform: { name: 'Transform', key: 'J', engineers: 1, time: { _: 14, glacier: 20 }, on: ['desert', 'tundra', 'plains', 'grass', 'hills', 'glacier', 'swamp', 'jungle'],
                 into: { desert: 'plains', tundra: 'plains', plains: 'grass', grass: 'hills', hills: 'plains', glacier: 'tundra', swamp: 'plains', jungle: 'plains' },
                 desc: 'Engineers only: desert or tundra to plains, plains to grassland, grassland to hills, hills to plains, glacier to tundra, swamp or jungle to plains.' },
    fortress:  { name: 'Fortress', key: 'Y', tech: 'construction', time: { _: 3 }, on: ['grass', 'plains', 'desert', 'tundra', 'forest', 'hills', 'mountains', 'jungle', 'swamp', 'glacier'],
                 desc: 'Doubles the defence of units inside and spares them from war weariness.' },
    airbase:   { name: 'Airbase', tech: 'radio', time: { _: 3 }, on: ['grass', 'plains', 'desert', 'tundra', 'forest', 'hills', 'mountains', 'jungle', 'swamp', 'glacier'],
                 desc: 'Aircraft can land and refuel here.' },
    polder:    { name: 'Build a polder', tech: 'economics', time: { _: 12 }, on: ['grass', 'plains', 'desert', 'tundra', 'swamp'],
                 desc: 'Walls off and drains the shallow sea next to this coast: it becomes farmed grassland. The Dutch build them twice as fast.' },
    plant:     { name: 'Plant forest', tech: 'naturalhistory', time: { _: 8 }, on: ['grass', 'plains', 'tundra'], into: { grass: 'forest', plains: 'forest', tundra: 'forest' },
                 desc: 'Grassland, plains or tundra becomes forest.' },
    park:      { name: 'National park', tech: 'naturalhistory', time: { _: 4 }, on: ['forest', 'jungle', 'hills', 'mountains', 'swamp', 'tundra', 'glacier', 'desert'],
                 desc: 'Sets this wild land aside for ever: no farms, mines, roads or cities. Its city gains culture, and content citizens once it has enough parks. Must be your own land with nothing built on it.' },
    clean:     { name: 'Clean pollution', key: 'P', time: { _: 3 }, on: ['grass', 'plains', 'desert', 'tundra', 'forest', 'hills', 'mountains', 'jungle', 'swamp', 'glacier'],
                 desc: 'Removes pollution from this tile.' }
  },

  /* Resources. kind: food (just better yields) | strategic (needed for some units) | luxury (+1 content citizen in every city).
     A resource counts for your nation once it is inside your borders and connected: a road, mine or farm on it, or a city.
     Sea resources (fish, whales, crabs, turtles, kelp, salmon, pearls, coral, amber and offshore oil) count as soon as they lie
     inside your borders; a Work Boat can build fishing boats on one for better yields.
     reveal = the technology that lets you see (and use) it. */
  SPECIALS: {
    wheat:     { name: 'Wheat',     kind: 'food', on: ['grass', 'plains'],               f: 2, p: 0, t: 0 },
    fish:      { name: 'Fish',      kind: 'food', on: ['ocean'],                         f: 2, p: 0, t: 0 },
    whales:    { name: 'Whales',    kind: 'food', on: ['ocean'],                         f: 1, p: 2, t: 0 },
    crabs:     { name: 'Crabs',     kind: 'food', on: ['ocean'],                         f: 1, p: 0, t: 2 },
    game:      { name: 'Game',      kind: 'food', on: ['forest', 'tundra'],              f: 2, p: 0, t: 0 },
    oasis:     { name: 'Oasis',     kind: 'food', on: ['desert'],                        f: 3, p: 0, t: 1 },
    fruit:     { name: 'Fruit',     kind: 'food', on: ['jungle'],                        f: 3, p: 0, t: 1 },
    buffalo:   { name: 'Buffalo',   kind: 'food', on: ['plains'],                        f: 0, p: 2, t: 0 },
    peat:      { name: 'Peat',      kind: 'food', on: ['swamp'],                         f: 0, p: 4, t: 0 },
    horses:    { name: 'Horses',    kind: 'strategic', on: ['plains', 'grass'],          f: 0, p: 2, t: 1 },
    iron:      { name: 'Iron',      kind: 'strategic', reveal: 'bronze', on: ['hills', 'mountains'], f: 0, p: 3, t: 0 },
    saltpeter: { name: 'Saltpeter', kind: 'strategic', reveal: 'gunpowder', on: ['desert', 'plains', 'hills'], f: 0, p: 2, t: 0 },
    coal:      { name: 'Coal',      kind: 'strategic', reveal: 'steamengine', on: ['hills', 'mountains'], f: 0, p: 3, t: 0 },
    oil:       { name: 'Oil',       kind: 'strategic', reveal: 'refining', on: ['desert', 'tundra', 'swamp', 'glacier', 'ocean'], f: 0, p: 4, t: 0 },
    aluminium: { name: 'Aluminium', kind: 'strategic', reveal: 'electricity', on: ['hills', 'mountains', 'plains'], f: 0, p: 2, t: 0 },
    uranium:   { name: 'Uranium',   kind: 'strategic', reveal: 'atomictheory', on: ['mountains', 'desert', 'tundra', 'hills'], f: 0, p: 2, t: 0 },
    gold:      { name: 'Gold',      kind: 'luxury', on: ['hills', 'mountains', 'desert'], f: 0, p: 0, t: 4 },
    gems:      { name: 'Gems',      kind: 'luxury', on: ['jungle', 'hills'],              f: 0, p: 0, t: 4 },
    silk:      { name: 'Silk',      kind: 'luxury', on: ['forest', 'jungle'],             f: 0, p: 0, t: 3 },
    spices:    { name: 'Spices',    kind: 'luxury', on: ['jungle', 'swamp'],              f: 1, p: 0, t: 2 },
    wine:      { name: 'Wine',      kind: 'luxury', on: ['hills', 'plains'],              f: 1, p: 0, t: 2 },
    furs:      { name: 'Furs',      kind: 'luxury', on: ['tundra', 'forest'],             f: 1, p: 0, t: 2 },
    pearls:    { name: 'Pearls',    kind: 'luxury', on: ['ocean'],                        f: 1, p: 0, t: 3 },
    coral:     { name: 'Coral',     kind: 'luxury', on: ['ocean'],                        f: 1, p: 1, t: 2 },
    // more food and production
    rice:      { name: 'Rice',      kind: 'food', on: ['grass', 'swamp'],                f: 2, p: 0, t: 0 },
    maize:     { name: 'Maize',     kind: 'food', on: ['plains', 'grass'],               f: 2, p: 0, t: 0 },
    cattle:    { name: 'Cattle',    kind: 'food', on: ['grass', 'plains'],               f: 1, p: 1, t: 0 },
    sheep:     { name: 'Sheep',     kind: 'food', on: ['hills', 'tundra'],               f: 1, p: 1, t: 0 },
    deer:      { name: 'Deer',      kind: 'food', on: ['forest', 'hills'],               f: 1, p: 1, t: 0 },
    stone:     { name: 'Stone',     kind: 'food', on: ['plains', 'desert', 'hills'],     f: 0, p: 2, t: 0 },
    copper:    { name: 'Copper',    kind: 'food', on: ['hills', 'desert', 'mountains'],  f: 0, p: 1, t: 2 },
    bananas:   { name: 'Bananas',   kind: 'food', on: ['jungle'],                        f: 2, p: 0, t: 0 },
    // a strategic resource of the industrial age: Mechanized Infantry run on rubber tyres
    rubber:    { name: 'Rubber',    kind: 'strategic', reveal: 'industrialization', on: ['jungle', 'swamp', 'forest'], f: 0, p: 1, t: 1 },
    // more luxuries
    ivory:     { name: 'Ivory',     kind: 'luxury', on: ['plains', 'jungle'],            f: 0, p: 1, t: 2 },
    incense:   { name: 'Incense',   kind: 'luxury', on: ['desert', 'plains'],            f: 0, p: 0, t: 3 },
    dyes:      { name: 'Dyes',      kind: 'luxury', on: ['jungle', 'forest'],            f: 0, p: 0, t: 3 },
    cotton:    { name: 'Cotton',    kind: 'luxury', on: ['grass', 'plains'],             f: 1, p: 0, t: 2 },
    tea:       { name: 'Tea',       kind: 'luxury', on: ['hills', 'grass'],              f: 1, p: 0, t: 2 },
    coffee:    { name: 'Coffee',    kind: 'luxury', on: ['hills', 'jungle'],             f: 0, p: 1, t: 2 },
    sugar:     { name: 'Sugar',     kind: 'luxury', on: ['grass', 'swamp', 'jungle'],    f: 1, p: 0, t: 2 },
    cocoa:     { name: 'Cocoa',     kind: 'luxury', on: ['jungle'],                      f: 1, p: 0, t: 2 },
    marble:    { name: 'Marble',    kind: 'luxury', on: ['hills', 'plains', 'desert'],   f: 0, p: 1, t: 2 },
    silver:    { name: 'Silver',    kind: 'luxury', on: ['hills', 'mountains', 'tundra'], f: 0, p: 0, t: 3 },
    jade:      { name: 'Jade',      kind: 'luxury', on: ['hills', 'mountains', 'jungle'], f: 0, p: 0, t: 3 },
    tobacco:   { name: 'Tobacco',   kind: 'luxury', on: ['grass', 'plains'],             f: 0, p: 0, t: 3 },
    // more of the sea
    turtles:   { name: 'Turtles',   kind: 'food', on: ['ocean'],                         f: 2, p: 0, t: 1 },
    kelp:      { name: 'Kelp',      kind: 'food', on: ['ocean'],                         f: 1, p: 1, t: 0 },
    salmon:    { name: 'Salmon',    kind: 'food', on: ['ocean'],                         f: 2, p: 1, t: 0 },
    amber:     { name: 'Amber',     kind: 'luxury', on: ['ocean'],                       f: 0, p: 0, t: 3 }
  },
  /* fishing boats built by a Work Boat on a sea resource: the extra yield for each */
  BOATS: { fish: { f: 1 }, crabs: { f: 1 }, turtles: { f: 1 }, salmon: { f: 1 }, kelp: { p: 1 }, whales: { p: 1 }, pearls: { t: 2 }, coral: { t: 2 }, amber: { t: 2 } },
  /* a city with walls fires once a turn at an enemy within range: `a` is its strength (x1 + `perSize` for each citizen),
     the best defence it has decides; `rounds` chances of 1 damage each, like a ranged attack */
  CITY_STRIKE: { rounds: 4, perSize: 0.03, walls: { a: 3, r: 1 }, castle: { a: 6, r: 1 }, starfort: { a: 10, r: 2 }, defencegrid: { a: 18, r: 2 } },
  /* the real works of named great writers, artists and musicians: a great person's work is the next of theirs not yet
     made this game; anyone not listed (or with every work made) creates a work with an invented title */
  GREAT_WORKS: {
    "Homer": ["The Iliad", "The Odyssey"],
    "Virgil": ["The Aeneid", "The Georgics"],
    "Sappho": ["Ode to Aphrodite"],
    "Herodotus": ["The Histories"],
    "Ovid": ["Metamorphoses", "Ars Amatoria"],
    "Sophocles": ["Oedipus Rex", "Antigone"],
    "Thucydides": ["History of the Peloponnesian War"],
    "William Shakespeare": ["Hamlet", "King Lear", "A Midsummer Night’s Dream"],
    "Dante Alighieri": ["The Divine Comedy", "La Vita Nuova"],
    "Miguel de Cervantes": ["Don Quixote", "Exemplary Novels"],
    "Leo Tolstoy": ["War and Peace", "Anna Karenina"],
    "Victor Hugo": ["Les Misérables", "The Hunchback of Notre-Dame"],
    "Johann Wolfgang von Goethe": ["Faust", "The Sorrows of Young Werther"],
    "Li Bai": ["Quiet Night Thought", "Drinking Alone by Moonlight"],
    "Murasaki Shikibu": ["The Tale of Genji"],
    "Du Fu": ["Spring View", "Ballad of the Army Carts"],
    "Matsuo Bashō": ["The Narrow Road to the Deep North"],
    "Kālidāsa": ["Shakuntala", "Meghaduta"],
    "Cao Xueqin": ["Dream of the Red Chamber"],
    "Ferdowsi": ["The Shahnameh"],
    "Hafez": ["The Divan of Hafez"],
    "Saadi": ["The Gulistan", "The Bustan"],
    "Ibn Khaldun": ["The Muqaddimah"],
    "al-Mutanabbi": ["The Diwan of al-Mutanabbi"],
    "Nizami Ganjavi": ["Layla and Majnun", "Khosrow and Shirin"],
    "Sor Juana Inés de la Cruz": ["First Dream", "Reply to Sor Filotea"],
    "Machado de Assis": ["Dom Casmurro", "The Posthumous Memoirs of Brás Cubas"],
    "Garcilaso de la Vega": ["The Royal Commentaries of the Incas"],
    "Thomas Mofolo": ["Chaka"],
    "Wole Soyinka": ["Death and the King’s Horseman", "Aké: The Years of Childhood"],
    "Snorri Sturluson": ["The Prose Edda", "Heimskringla"],
    "Alexander Pushkin": ["Eugene Onegin", "Boris Godunov"],
    "Jonathan Swift": ["Gulliver’s Travels", "A Modest Proposal"],
    "Robert Burns": ["Tam o’ Shanter", "Auld Lang Syne"],
    "Hans Christian Andersen": ["The Little Mermaid", "The Snow Queen", "The Ugly Duckling"],
    "Fyodor Dostoevsky": ["Crime and Punishment", "The Brothers Karamazov"],
    "Phidias": ["Athena Parthenos", "The Statue of Zeus at Olympia"],
    "Praxiteles": ["Aphrodite of Knidos", "Hermes and the Infant Dionysus"],
    "Apelles": ["Aphrodite Anadyomene"],
    "Polykleitos": ["The Doryphoros", "The Diadumenos"],
    "Myron": ["The Discobolus"],
    "Lysippos": ["The Apoxyomenos"],
    "Leonardo da Vinci": ["The Mona Lisa", "The Last Supper", "Lady with an Ermine"],
    "Rembrandt": ["The Night Watch", "The Anatomy Lesson of Dr Tulp"],
    "Michelangelo": ["David", "The Ceiling of the Sistine Chapel", "The Pietà"],
    "Albrecht Dürer": ["Melencolia I", "Young Hare"],
    "Claude Monet": ["Impression, Sunrise", "Water Lilies"],
    "Vincent van Gogh": ["The Starry Night", "Sunflowers"],
    "Gu Kaizhi": ["Admonitions of the Instructress to the Court Ladies", "Nymph of the Luo River"],
    "Katsushika Hokusai": ["The Great Wave off Kanagawa", "Thirty-six Views of Mount Fuji"],
    "Wu Daozi": ["The Eighty-seven Immortals"],
    "Sesshū Tōyō": ["Winter Landscape", "Long Landscape Scroll"],
    "Kim Hong-do": ["The Wrestling Match", "The Village School"],
    "Raja Ravi Varma": ["Shakuntala", "Damayanti and the Swan"],
    "Kamāl ud-Dīn Behzād": ["The Seduction of Yusuf", "The Building of the Castle of Khawarnaq"],
    "Reza Abbasi": ["Two Lovers", "Youth Reading"],
    "Matrakçı Nasuh": ["The Map of Istanbul"],
    "Sultan Muhammad": ["The Court of Gayumars"],
    "Aleijadinho": ["The Twelve Prophets of Congonhas"],
    "Olowe of Ise": ["The Veranda Posts of Ikere"],
    "Tarsila do Amaral": ["Abaporu", "Operários"],
    "Frida Kahlo": ["The Two Fridas", "Self-Portrait with Thorn Necklace and Hummingbird"],
    "Guaman Poma": ["The First New Chronicle and Good Government"],
    "Andrei Rublev": ["The Trinity"],
    "Ilya Repin": ["Barge Haulers on the Volga", "Reply of the Zaporozhian Cossacks"],
    "Edvard Munch": ["The Scream", "The Sick Child"],
    "John Constable": ["The Hay Wain", "Salisbury Cathedral from the Meadows"],
    "Ivan Aivazovsky": ["The Ninth Wave"],
    "Pindar": ["The Olympian Odes", "The Pythian Odes"],
    "Mesomedes": ["Hymn to the Sun", "Hymn to Nemesis"],
    "Romanos the Melodist": ["Kontakion on the Nativity"],
    "Timotheus of Miletus": ["The Persians"],
    "Aristoxenus": ["Elements of Harmony"],
    "Johann Sebastian Bach": ["Mass in B minor", "The Brandenburg Concertos", "St Matthew Passion"],
    "Wolfgang Amadeus Mozart": ["The Magic Flute", "Requiem", "Don Giovanni"],
    "Ludwig van Beethoven": ["Symphony No. 9", "Moonlight Sonata", "Symphony No. 5"],
    "Frédéric Chopin": ["Nocturnes", "Revolutionary Étude"],
    "Antonio Vivaldi": ["The Four Seasons", "Gloria"],
    "Pyotr Tchaikovsky": ["Swan Lake", "The Nutcracker", "The 1812 Overture"],
    "Tansen": ["Raga Miyan ki Malhar", "Raga Darbari Kanada"],
    "Bo Ya": ["High Mountains and Flowing Water"],
    "Yatsuhashi Kengyō": ["Rokudan no Shirabe"],
    "Purandara Dasa": ["The Pillari Gitas"],
    "Tyagaraja": ["The Pancharatna Kritis"],
    "al-Farabi": ["The Great Book of Music"],
    "Safi al-Din al-Urmawi": ["The Book of Cycles"],
    "Heitor Villa-Lobos": ["Bachianas Brasileiras", "Chôros"],
    "Chiquinha Gonzaga": ["Ó Abre Alas", "Corta-Jaca"],
    "Miriam Makeba": ["Pata Pata", "The Click Song"],
    "Ali Farka Touré": ["Talking Timbuktu"],
    "Fela Kuti": ["Zombie", "Water No Get Enemy"],
    "Turlough O’Carolan": ["Carolan’s Concerto", "Sheebeg and Sheemore"],
    "Edvard Grieg": ["Peer Gynt", "Piano Concerto in A minor"],
    "Jean Sibelius": ["Finlandia", "Valse triste"],
    "Modest Mussorgsky": ["Pictures at an Exhibition", "Night on Bald Mountain", "Boris Godunov"],
    "Carl Nielsen": ["The Inextinguishable"],
    "Nikolai Rimsky-Korsakov": ["Scheherazade", "Flight of the Bumblebee"]
  },
  /* pillaging: a military unit in enemy land (at war) wrecks one improvement for gold and heals; ships can wreck fishing
     boats. A worker rebuilds a pillaged improvement in a third of the usual time (`repair`). Gold rises with the era. */
  PILLAGE: { order: ['mine', 'farm', 'fortress', 'airbase', 'rail', 'road'], gold: { mine: 15, farm: 12, fortress: 20, airbase: 25, rail: 10, road: 5, boats: 12 }, perEra: 0.5, heal: 3, repair: 3, grievance: 4 },
  /* tech boosts: doing something related to a technology takes `cut` off its cost. Each boost is earned once; the condition
     for each is checked at the end of every turn (the engine holds the tests, keyed like this list). */
  BOOST: { cut: 0.4, costMul: 1.1 },      // research costs a little more overall, since boosts win much of it back
  BOOSTS: {
    bronze: 'Own a mine.', masonry: 'Found a city on or beside hills.', horse: 'Have Horses in your land.', pottery: 'Found a second city.',
    mapmaking: 'Found a city on the coast.', writing: 'Meet a city-state.', ceremonial: 'Grow a city to size 3.', warriorcode: 'Have 3 military units.',
    calendar: 'Build 3 farms.', wheel: 'Build 4 roads.', codeoflaws: 'Found a third city.',
    currency: 'Own a luxury resource.', iron: 'Have Iron in your land.', math: 'Build 2 libraries.', seafaring: 'Have 2 cities on the coast.',
    trade: 'Meet 3 other nations.', philosophy: 'Build 3 temples.', astronomy: 'Grow a city to size 6.', construction: 'Found a fourth city.',
    engineering: 'Build City Walls in 2 cities.', drama: 'Make a great work.', literacy: 'Build 3 libraries.', monarchy: 'Have 6 military units.', republic: 'Found a fifth city.',
    feudalism: 'Build 6 farms.', banking: 'Build 2 markets.', navigation: 'Have 3 ships.', university: 'Build 4 libraries.', theology: 'Found a religion.',
    medicine: 'Grow a city to size 10.', architecture: 'Build a world wonder.', chivalry: 'Have 3 mounted units.', guilds: 'Own 3 different luxuries.',
    gunpowder: 'Have Saltpeter in your land.', economics: 'Build 2 banks.', printingpress: 'Keep 3 great works in your cities.', theoryofgravity: 'Build 2 universities.',
    humanism: 'Keep 5 great works in your cities.', acoustics: 'Build 2 amphitheatres.', democracy: 'Grow a city to size 12.',
    railroad: 'Build 15 roads.', explosives: 'Build 10 mines.', electricity: 'Build a Harbour in 3 cities.', sanitation: 'Grow a city to size 16.', archaeology: 'Build a museum.',
    industrialization: 'Build 3 workshops.', flight: 'Build 3 factories.', refrigeration: 'Build 20 farms.', radio: 'Keep 8 great works in your cities.',
    computers: 'Build 3 research labs.', recycling: 'Build 5 factories.', ai: 'Build 6 research labs.', climateeng: 'Live through a climate crisis (the second stage of warming).'
  },
  /* museum themes: every three works in a city from the same era, or by the same nation, make a theme
     (the larger of the two counts) worth extra culture and tourism */
  THEME: { n: 3, cul: 2, tour: 2 },
  /* the World Games: from turn `from`, every `every` turns a nation hosts the games of the world. Hosting costs gold (`cost`
     plus `perEra` for each era) and brings culture and tourism (in the host city for `tourTurns`); medals bring culture,
     and the winner is admired abroad */
  ALIENS: { era: 5, late: 0.72, chance: 0.06, minDist: 4, moods: { trade: 1, tribute: 1, invade: 1 }, every: 10, rounds: 3, techGold: 260, techEra: 40,
            tribute: 0.25, tributeMin: 60, raiders: 3, wave: 2, spawnEvery: 4, maxSaucers: 8, invadeStay: 80,
            reward: { techs: 2, gold: 300, culture: 200, admire: 15 } },
  GAMES: { from: 90, every: 40, cost: 120, perEra: 40, hostCul: 40, hostTour: 6, tourTurns: 20, medals: [60, 35, 20], admire: 6 },
  RES_TRADE_TURNS: 20,
  /* Strategic resources come in amounts: each connected source supports `perSource` units that need it, each import or
     city-state share `perImport`. Units already in the field are never lost, but no more can be built past the limit. */
  STRATEGIC: { perSource: 4, perImport: 2 },
  /* Luxury monopolies: a nation whose land holds at least `share` of every source of a luxury on the map (at least `min`
     of them, and more than any other nation) gets that luxury's monopoly bonus. */
  MONOPOLY: { share: 0.5, min: 2,
    gold:   { desc: '+15% gold in every city.', fx: { goldMul: 0.15 } },
    gems:   { desc: '+15% culture in every city.', fx: { cultureMul: 0.15 } },
    silk:   { desc: '+1 trade in every city.', fx: { cityT: 1 } },
    spices: { desc: '+1 food in every city.', fx: { cityF: 1 } },
    wine:   { desc: '+1 content citizen in every city.', fx: { content: 1 } },
    furs:   { desc: '+1 shield in every city.', fx: { cityP: 1 } },
    pearls: { desc: '+10% science in every city.', fx: { sciMul: 0.1 } },
    coral:  { desc: '+1 food in every coastal city.', fx: { coastF: 1 } },
    ivory:   { desc: '+15% production on military units.', fx: { milProd: 0.15 } },
    incense: { desc: '+1 faith in every city.', fx: { cityFaith: 1 } },
    dyes:    { desc: '+15% great people points.', fx: { gpMul: 0.15 } },
    cotton:  { desc: '+15% from trade routes.', fx: { tradeMul: 0.15 } },
    tea:     { desc: '+1 culture in every city.', fx: { cityCul: 1 } },
    coffee:  { desc: '+5% production in every city.', fx: { prodMul: 0.05 } },
    sugar:   { desc: 'Luxury spending makes 25% more citizens happy.', fx: { luxMul: 0.25 } },
    cocoa:   { desc: '+10% gold in every city.', fx: { goldMul: 0.1 } },
    marble:  { desc: '+15% production on wonders.', fx: { wonderProd: 0.15 } },
    silver:  { desc: 'Upgrading units costs 25% less.', fx: { upgradeCost: 0.75 } },
    jade:    { desc: 'Temples make one more citizen content.', fx: { templeContent: 1 } },
    tobacco: { desc: 'Buying costs 10% less.', fx: { buyDisc: 0.1 } },
    amber:   { desc: '+1 shield in every coastal city.', fx: { coastP: 1 } } },
  /* luxuries keep their worth but with diminishing returns: the first `full` each make one citizen content in every
     city; after that it takes `per` more luxuries for each extra content citizen */
  LUX_CONTENT: { full: 4, per: 2 },
  /* Migration: every `every` turns, people leave cities of at least `minSize` that are in disorder or starving (chance
     `chance` each) for a happier, well-fed city within `range` tiles, their own nation's first, then a nation at peace. */
  MIGRATION: { every: 5, minSize: 4, chance: 0.5, range: 10, gap: 10, foreign: 0.5 },
  /* Vassals: a nation beaten in war can surrender and serve another. Each turn it pays `base` + `perCity` per city in
     tribute (never more than `cap` of its treasury). It fights its master's wars and starts none of its own. It breaks
     free once its army reaches `free` of its master's (after `minTurns`), or when its master falls. Surrender needs
     the loser's army below `surrender` of the winner's. */
  VASSAL: { base: 2, perCity: 1, cap: 0.25, free: 0.9, minTurns: 20, surrender: 0.45 },
  /* Espionage (an optional rule): a Spy or Diplomat can be stationed in a foreign city as an agent. Agents run one
     mission at a time (turns, base success chance); a counter-agent in your own city catches enemy agents in cities
     within `counterRange`. Agents rank up with each success (+`rankBonus` per rank, up to 3). */
  SPY: {
    counter: 0.25, counterRange: 6, rankBonus: 0.08, caughtGrievance: 15,
    MISSIONS: {
      intel:    { name: 'Gather intelligence', turns: 0, chance: 1, desc: 'See the city, its production and its research while stationed. Safe.' },
      steal:    { name: 'Steal technology', turns: 8, chance: 0.6, desc: 'Learn a technology they know and you lack.' },
      sabotage: { name: 'Sabotage production', turns: 5, chance: 0.65, desc: 'Destroy the shields stored toward what the city is building.' },
      unrest:   { name: 'Foment unrest', turns: 6, chance: 0.6, desc: 'Stir up the people: the city loses loyalty and may riot.' },
      wonder:   { name: 'Sabotage a wonder', turns: 6, chance: 0.5, desc: 'Set back the wonder this city is building by half.' },
      rig:      { name: 'Rig the Congress', turns: 0, chance: 1, desc: 'While stationed: one extra vote for you at every World Congress session.' },
      assassin: { name: 'Assassinate a great person', turns: 6, chance: 0.4, nation: 1, caught: 2, desc: 'Kill one of their great people (or a great general or admiral) within 4 tiles of the city before they are used. Getting caught is a grave insult.' },
      artheft:  { name: 'Steal a great work', turns: 8, chance: 0.45, nation: 1, desc: 'Steal a great work or artifact from the city and bring it home to one of your cities with a free slot for it.' },
      coup:     { name: 'Stage a coup', turns: 6, chance: 0.45, cs: 1, desc: 'City-states only: overthrow the pro-ally faction. You become the city-state\u2019s ally and its old ally loses most of its influence.' }
    }
  },
  /* Deals over time (Talks): gold every turn, and research agreements. A cancelled deal angers the other side. */
  DEALS: { turns: 20, gpt: [2, 5, 10, 20], research: { turns: 15, cost: [60, 120, 200, 300, 450, 600] }, cancelAtt: -15 },
  /* Corporations (The Corporation): found one on a connected luxury or strategic resource for `cost` gold. Every
     `every` turns it opens a branch in another city within `range` (yours first, then nations at peace with you).
     The owner earns `own` gold per branch at home and `abroad` gold (plus `tour` tourism) per branch abroad; a city
     with a branch gets +`host` trade. A city holds at most `perCity` branches; a nation can own `max` corporations. */
  /* war: weariness gained per turn at war, per unit and per city lost; winning margin needed to set terms */
  /* City projects: things a city can work on between normal builds. They never finish; each turn the city's
     shields are turned into something else at `rate`. Festival also keeps one citizen content while it runs;
     drills give experience to the units in the city, up to `cap`. */
  PROJECTS: {
    wealth: { name: 'Coinage', sub: 'Turn shields into gold', rate: 1 },
    research: { name: 'Research grants', sub: 'Turn shields into science', tech: 'writing', rate: 0.5 },
    festival: { name: 'Festival', sub: 'Turn shields into culture; one citizen content', tech: 'mysticism', rate: 0.5, content: 1 },
    drills: { name: 'Military drills', sub: 'Train the units in this city', tech: 'bronze', rate: 0.25, cap: 10 }
  },
  /* Harvests: every `every` turns each landmass has a good, normal or poor year for `lasts` turns. A good year adds
     `food` food to every city on it, a poor one takes it away (a Granary keeps its city fed). Famine relief costs
     `relief` gold per city size and ends a poor harvest in that city. */
  HARVEST: { every: 10, lasts: 10, good: 0.15, poor: 0.18, food: 2, relief: 4 },
  /* The world market for luxuries: each luxury has a price that rises the fewer nations hold it; every copy a
     nation holds beyond the first is sold there each turn (income capped at `cap` gold a turn). */
  MARKET: { base: 2, min: 1, max: 8, cap: 25 },
  /* A city left in disorder for `riot` turns in a row declares itself a free city (a city-state); a warning comes at `warn`. */
  INDEPENDENCE: { riot: 8, warn: 5 },
  /* Great Generals have names, a trait and a working life of about `life` turns (scaled by game length). */
  GGT: {
    bold: { name: 'the Bold', desc: '+10% attack for units nearby', atk: 0.1 },
    stubborn: { name: 'the Unyielding', desc: '+10% defence for units nearby', def: 0.1 },
    siege: { name: 'the Besieger', desc: '+20% for units nearby attacking a city', city: 0.2 },
    teacher: { name: 'the Teacher', desc: '+1 more experience per battle for units nearby', xp: 1 }
  },
  GG_LIFE: 60,
  /* Great Admirals come from experience won at sea: ships within auraR get +aura strength and heal +heal a turn.
     An admiral can raise a fleet (`fleet` veteran warships of the best kind you can build) or make a famous voyage. */
  GA: { base: 20, growth: 1.6, aura: 0.15, auraR: 2, heal: 2, fleet: 2 },
  /* A famous battle: `clashes` fights within `r` tiles of each other, no more than `gap` turns apart. */
  BATTLES: { clashes: 24, r: 2, gap: 5 },
  GG_NAMES: ['Aldric', 'Bertran', 'Casimir', 'Darius', 'Edmund', 'Faro', 'Gaius', 'Hakon', 'Idris', 'Jorund', 'Kasim', 'Leontes', 'Marek', 'Nikolai', 'Osric', 'Pyrrhus', 'Quintus', 'Rurik', 'Sancho', 'Tariq',
    'Ulric', 'Valens', 'Wenceslas', 'Xian', 'Yusuf', 'Zoran', 'Ansgar', 'Brennus', 'Corvin', 'Daumantas', 'Eamon', 'Florian', 'Galen', 'Hamid', 'Ingvar', 'Jaromir', 'Kenji', 'Lucan', 'Mateus', 'Nestor', 'Orhan', 'Piet', 'Radu', 'Stellan', 'Tomas', 'Vidar'],
  /* A demilitarized border, part of peace terms: for `turns` turns the loser keeps its armies (`units` or more
     military units) at least `range` tiles from the winner's cities, after `grace` turns to withdraw. */
  DMZ: { turns: 20, range: 4, units: 2, grace: 2 },
  /* What leaders remember of other nations' deeds: each deed fades by half every `half` turns; the total is capped. */
  /* Strategic resources that are worked run out after `life` turns of work (scaled to game pace); a warning comes at
     `warn` of the way, and new deposits of the same resource are found somewhere in the world `refind` turns later. */
  DEPLETE: { life: { iron: 220, saltpeter: 200, coal: 260, oil: 240, aluminium: 260, uranium: 300 }, warn: 0.85, refind: 12 },
  /* Spring floods: each spring, a city with at least `rivers` river tiles near it may see the river flood (`chance`).
     Flooded tiles give +1 food (+2 in desert) that spring; `damage` of flooded farms are washed away unless the city
     has a Flood Barrier or its nation has the Hoover Dam. A city on the river may suffer a great flood (`great`, more
     with each stage of warming): half its stored food lost, perhaps a citizen, then +2 food for 15 turns from the silt. */
  FLOODS: { chance: 0.3, rivers: 2, damage: 0.12, startTurn: 20, great: 0.05, greatClimate: 0.03 },
  /* A historic moment for each nation: when it first meets its goal it begins a golden age of `turns` turns. */
  HISTORIC_TURNS: 10,
  /* Leader traits: a small personal trait for each nation's usual leader (alternative leaders have their own). */
  LEADER_TRAITS: {
    Romans: { name: 'Pax Augusta', desc: '+5% gold.', fx: { goldMul: 0.05 } },
    Egyptians: { name: 'Expedition to Punt', desc: 'Trade routes give 10% more.', fx: { tradeMul: 0.1 } },
    Chinese: { name: 'First Emperor', desc: '+10% production on wonders.', fx: { wonderProd: 0.1 } },
    Persians: { name: 'King of Kings', desc: 'Land units attack with +5% strength.', fx: { attackMul: 0.05 } },
    Malians: { name: 'The Pilgrimage', desc: '+1 faith in every city.', fx: { cityFaith: 1 } },
    English: { name: 'Gloriana', desc: 'Great people come 10% faster.', fx: { gpMul: 0.1 } },
    Japanese: { name: 'The Long Peace', desc: 'Units in your territory get +10% defence.', fx: { homeDef: 0.1 } },
    Aztecs: { name: 'Tlatoani', desc: '+10% production on military units.', fx: { milProd: 0.1 } },
    Greeks: { name: 'Age of Pericles', desc: '+5% science.', fx: { sciMul: 0.05 } },
    Mongols: { name: 'Yam Riders', desc: 'Mounted units attack with +10% strength.', fx: { mountedAtk: 0.1 } },
    Vikings: { name: 'Varangian', desc: 'Land units attack with +5% strength.', fx: { attackMul: 0.05 } },
    Zulus: { name: 'Horns of the Buffalo', desc: 'Your units heal 1 more a turn.', fx: { healPlus: 1 } },
    Ottomans: { name: 'The Lawgiver', desc: '+5% gold.', fx: { goldMul: 0.05 } },
    Russians: { name: 'Enlightened Empress', desc: '+5% science.', fx: { sciMul: 0.05 } },
    Incas: { name: 'Earth Shaker', desc: '+5% production.', fx: { prodMul: 0.05 } },
    Arabs: { name: 'House of Wisdom', desc: '+5% science.', fx: { sciMul: 0.05 } },
    French: { name: 'Grande Arm\u00e9e', desc: 'Land units attack with +5% strength.', fx: { attackMul: 0.05 } },
    Germans: { name: 'Realpolitik', desc: 'Gifts to city-states win 25% more influence.', fx: { giftMul: 0.25 } },
    Spanish: { name: 'Most Catholic', desc: '+1 faith in every city.', fx: { cityFaith: 1 } },
    Indians: { name: 'Dhamma', desc: '+1 faith from every Temple.', fx: { templeFaith: 1 } },
    Koreans: { name: 'Hangul', desc: 'Great people come 10% faster.', fx: { gpMul: 0.1 } },
    Babylonians: { name: 'The Code', desc: 'One more city before empire size causes unrest.', fx: { empireFree: 1 } },
    Americans: { name: 'Union', desc: '+5% production.', fx: { prodMul: 0.05 } },
    Ethiopians: { name: 'Victor of Adwa', desc: 'Units in your territory get +10% defence.', fx: { homeDef: 0.1 } },
    Dutch: { name: 'The Silent Prince', desc: '+5% gold.', fx: { goldMul: 0.05 } },
    Portuguese: { name: 'The Perfect Prince', desc: 'Each trade route earns +1 trade.', fx: { routeBonus: 1 } },
    Polish: { name: 'Builder of Krak\u00f3w', desc: '+1 culture in every city.', fx: { cityCul: 1 } },
    Byzantines: { name: 'The Purple Empress', desc: 'Great people come 10% faster.', fx: { gpMul: 0.1 } },
    Khmer: { name: 'The Hospitals', desc: 'Your units heal 1 more a turn.', fx: { healPlus: 1 } },
    Celts: { name: 'Revolt of the Iceni', desc: 'Units in your territory get +10% defence.', fx: { homeDef: 0.1 } },
    Maya: { name: 'Warrior Queen of Naranjo', desc: 'Land units attack with +5% strength.', fx: { attackMul: 0.05 } },
    Carthaginians: { name: 'The Byrsa', desc: 'Settlers cost 15% less.', fx: { settlerCost: 0.85 } },
    Vietnamese: { name: 'Rider of the Elephant', desc: 'Mounted units attack with +10% strength.', fx: { mountedAtk: 0.1 } },
    Polynesians: { name: 'Discoverer', desc: 'Every unit sees one tile further.', fx: { sight: 1 } },
    Swahili: { name: 'Father of Gifts', desc: 'Gifts to city-states win 25% more influence.', fx: { giftMul: 0.25 } },
    Hungarians: { name: 'Bibliotheca Corviniana', desc: '+5% science.', fx: { sciMul: 0.05 } },
    Swedes: { name: 'Minerva of the North', desc: '+1 culture in every city.', fx: { cityCul: 1 } },
    Mapuche: { name: 'The Young Toqui', desc: 'Your units heal 1 more a turn.', fx: { healPlus: 1 } },
    Hittites: { name: 'Great King', desc: '+10% production on military units.', fx: { milProd: 0.1 } },
    Venetians: { name: 'Doge of the Crusade', desc: 'Every enemy unit you defeat brings 8 gold.', fx: { plunder: 8 } },
    Kush: { name: 'The One-Eyed Candace', desc: 'Units in your territory get +10% defence.', fx: { homeDef: 0.1 } },
    Brazilians: { name: 'The Magnanimous', desc: '+5% science.', fx: { sciMul: 0.05 } }
  },
  /* Named great people: historical figures by the culture of the nation they are born to, used in order. */
  GP_NAMES: {
    classical: {
      gscientist: ['Archimedes', 'Euclid', 'Hypatia', 'Ptolemy', 'Eratosthenes', 'Galen', 'Hipparchus', 'Aristarchus of Samos'],
      gprophet: ['Augustine of Hippo', 'Origen', 'Benedict of Nursia', 'John Chrysostom', 'Basil of Caesarea', 'Plotinus'],
      gartist: ['Phidias', 'Praxiteles', 'Apelles', 'Polykleitos', 'Myron', 'Lysippos'],
      gwriter: ['Homer', 'Virgil', 'Sappho', 'Herodotus', 'Ovid', 'Sophocles', 'Thucydides'],
      gmusician: ['Pindar', 'Terpander', 'Aristoxenus', 'Mesomedes', 'Romanos the Melodist', 'Timotheus of Miletus'],
      gmerchant: ['Hanno the Navigator', 'Pytheas', 'Hippalus', 'Atticus', 'Crassus'],
      gengineer: ['Vitruvius', 'Apollodorus of Damascus', 'Hero of Alexandria', 'Ctesibius', 'Isidore of Miletus', 'Anthemius of Tralles']
    },
    european: {
      gscientist: ['Isaac Newton', 'Marie Curie', 'Galileo Galilei', 'Charles Darwin', 'Johannes Kepler', 'Nicolaus Copernicus', 'Michael Faraday', 'Carl Linnaeus'],
      gprophet: ['Francis of Assisi', 'Martin Luther', 'Hildegard of Bingen', 'Thomas Aquinas', 'Joan of Arc', 'John Wesley'],
      gartist: ['Leonardo da Vinci', 'Rembrandt', 'Michelangelo', 'Albrecht D\u00fcrer', 'Claude Monet', 'Vincent van Gogh'],
      gwriter: ['William Shakespeare', 'Dante Alighieri', 'Miguel de Cervantes', 'Leo Tolstoy', 'Victor Hugo', 'Johann Wolfgang von Goethe'],
      gmusician: ['Johann Sebastian Bach', 'Wolfgang Amadeus Mozart', 'Ludwig van Beethoven', 'Fr\u00e9d\u00e9ric Chopin', 'Antonio Vivaldi', 'Pyotr Tchaikovsky'],
      gmerchant: ['Jakob Fugger', 'Cosimo de\u2019 Medici', 'Marco Polo', 'Thomas Gresham', 'Francesco Datini', 'Josiah Wedgwood'],
      gengineer: ['Filippo Brunelleschi', 'Isambard Kingdom Brunel', 'Gustave Eiffel', 'James Watt', 'Thomas Telford', 'Nikola Tesla']
    },
    asian: {
      gscientist: ['Zhang Heng', 'Shen Kuo', 'Aryabhata', 'Jang Yeong-sil', 'Su Song', 'Zu Chongzhi', 'Seki Takakazu', 'Brahmagupta'],
      gprophet: ['Laozi', 'K\u016bkai', 'Xuanzang', 'Bodhidharma', 'Shinran', 'Wonhyo'],
      gartist: ['Gu Kaizhi', 'Katsushika Hokusai', 'Wu Daozi', 'Sessh\u016b T\u014dy\u014d', 'Kim Hong-do', 'Raja Ravi Varma'],
      gwriter: ['Li Bai', 'Murasaki Shikibu', 'Du Fu', 'Matsuo Bash\u014d', 'K\u0101lid\u0101sa', 'Cao Xueqin'],
      gmusician: ['Tansen', 'Bo Ya', 'Yatsuhashi Kengy\u014d', 'Pak Yeon', 'Purandara Dasa', 'Tyagaraja'],
      gmerchant: ['Fan Li', 'L\u00fc Buwei', 'Shen Wansan', 'Mitsui Takatoshi', 'Jamsetji Tata', 'Im Sang-ok'],
      gengineer: ['Li Bing', 'Lu Ban', 'Li Chun', 'Bi Sheng', 'Cai Lun', 'Yuwen Kai']
    },
    babylonian: {
      gscientist: ['Ibn al-Haytham', 'al-Khwarizmi', 'Ibn Sina', 'al-Biruni', 'Omar Khayyam', 'al-Battani', 'Ulugh Beg', 'Imhotep'],
      gprophet: ['Zarathustra', 'Rumi', 'al-Ghazali', 'Rabia of Basra', 'Ibn Arabi', 'Mani'],
      gartist: ['Kam\u0101l ud-D\u012bn Behz\u0101d', 'Reza Abbasi', 'Matrak\u00e7\u0131 Nasuh', 'Sultan Muhammad', 'Ibn Muqla', 'Nakka\u015f Osman'],
      gwriter: ['Ferdowsi', 'Hafez', 'Saadi', 'Ibn Khaldun', 'al-Mutanabbi', 'Nizami Ganjavi'],
      gmusician: ['Ziryab', 'al-Farabi', 'Ishaq al-Mawsili', 'Safi al-Din al-Urmawi', 'Itri', 'Ibrahim al-Mawsili'],
      gmerchant: ['Ibn Battuta', 'Ahmad ibn Majid', 'Khadija bint Khuwaylid', 'Ibn Hawqal', 'Sulayman al-Tajir'],
      gengineer: ['Mimar Sinan', 'al-Jazari', 'Taqi al-Din', 'Ustad Ahmad Lahauri', 'the Banu Musa']
    },
    tropical: {
      gscientist: ['Ahmad Baba', 'Nezahualc\u00f3yotl', 'Oswaldo Cruz', 'Carlos Chagas', 'Mohammed Bagayogo', 'Vital Brazil'],
      gprophet: ['Kimpa Vita', 'Ce Acatl Topiltzin', 'P\u0101\u02bbao', 'Chilam Balam', 'Simon Kimbangu'],
      gartist: ['Aleijadinho', 'Olowe of Ise', 'Igueghae', 'Tarsila do Amaral', 'Frida Kahlo', 'Guaman Poma'],
      gwriter: ['Sor Juana In\u00e9s de la Cruz', 'Machado de Assis', 'Garcilaso de la Vega', 'Thomas Mofolo', 'Wole Soyinka'],
      gmusician: ['Heitor Villa-Lobos', 'Chiquinha Gonzaga', 'Miriam Makeba', 'Ali Farka Tour\u00e9', 'Fela Kuti'],
      gmerchant: ['Bar\u00e3o de Mau\u00e1', 'Jaja of Opobo', 'Delmiro Gouveia', 'Francisco Matarazzo'],
      gengineer: ['Alberto Santos-Dumont', 'Andr\u00e9 Rebou\u00e7as', 'Mestre Valentim', 'Carlos Lauro']
    },
    celtic: {
      gscientist: ['Tycho Brahe', 'Anders Celsius', 'Niels Bohr', 'Dmitri Mendeleev', 'Mikhail Lomonosov', 'James Clerk Maxwell', 'Robert Boyle', 'William Rowan Hamilton'],
      gprophet: ['Saint Patrick', 'Saint Columba', 'Saint Brigid', 'Ansgar', 'Sergius of Radonezh', 'Bede'],
      gartist: ['Andrei Rublev', 'Ilya Repin', 'Edvard Munch', 'John Constable', 'Ivan Aivazovsky'],
      gwriter: ['Snorri Sturluson', 'Alexander Pushkin', 'Jonathan Swift', 'Robert Burns', 'Hans Christian Andersen', 'Fyodor Dostoevsky'],
      gmusician: ['Turlough O\u2019Carolan', 'Edvard Grieg', 'Jean Sibelius', 'Modest Mussorgsky', 'Carl Nielsen', 'Nikolai Rimsky-Korsakov'],
      gmerchant: ['Grigory Stroganov', 'Savva Morozov', 'Ottar of H\u00e5logaland', 'Arthur Guinness', 'Thomas Lipton'],
      gengineer: ['John Loudon McAdam', 'Ivan Kulibin', 'Christopher Polhem', 'Alexander Graham Bell', 'Vladimir Shukhov', 'Charles Parsons']
    }
  },
  /* Alternative leaders: some nations can be led by a second historical leader, with a trait of their own, another
     historical agenda and personality, and a different portrait. look: [headwear, its colour, robe, long hair]. */
  ALT_LEADERS: {
    Romans: { leader: 'Julius Caesar', trait: { name: 'Veni, Vidi, Vici', desc: 'Land units attack with +10% strength.', fx: { attackMul: 0.1 } }, agenda: ['army', 'Crossing the Rubicon'], pers: [9, 8, 5, 4, 3, 5, 4, 4], look: ['laurel', '#3a7a2a', '#7a1a1a'] },
    Egyptians: { leader: 'Ramesses II', trait: { name: 'Builder of Abu Simbel', desc: '+1 culture in every city.', fx: { cityCul: 1 } }, agenda: ['army', 'Victor of Kadesh'], pers: [8, 6, 8, 4, 6, 5, 2, 5], look: ['nemes', '#2a4a9a', '#f0ece0'] },
    Chinese: { leader: 'Wu Zetian', trait: { name: 'The Examinations', desc: 'Great people come 15% faster.', fx: { gpMul: 0.15 } }, agenda: ['loyal', 'Eyes of the Empress'], pers: [5, 6, 6, 7, 7, 5, 3, 7], look: ['mianguan', '#1b1b1b', '#c9a040', 1] },
    Persians: { leader: 'Darius I', trait: { name: 'The Royal Road', desc: 'Trade routes give 15% more.', fx: { tradeMul: 0.15 } }, agenda: ['wide', 'King of Lands'], pers: [6, 8, 6, 5, 4, 7, 3, 6], look: ['turbancrown', '#d9b24a', '#4a2a7a'] },
    English: { leader: 'Victoria', trait: { name: 'Workshop of the World', desc: '+10% production.', fx: { prodMul: 0.1 } }, agenda: ['wide', 'Empire Builder'], pers: [5, 8, 6, 6, 4, 8, 9, 6], look: ['crown', '#e2c045', '#1a1a1a', 1] },
    Japanese: { leader: 'Hōjō Tokimune', trait: { name: 'Divine Wind', desc: 'Units in your territory get +15% defence.', fx: { homeDef: 0.15 } }, agenda: ['loyal', 'Shield of the Islands'], pers: [7, 4, 4, 5, 8, 4, 7, 9], look: ['eboshi', '#1b1b1b', '#6a2a2a'] },
    Greeks: { leader: 'Gorgo', trait: { name: 'Spartan Discipline', desc: 'Land units attack with +5% strength and heal 1 more a turn.', fx: { attackMul: 0.05, healPlus: 1 } }, agenda: ['army', 'Thermopylae'], pers: [9, 4, 3, 5, 5, 3, 3, 8], look: ['helmet', '#9a2b22', '#5a3a2a', 1] },
    Mongols: { leader: 'Kublai Khan', trait: { name: 'Yuan Emperor', desc: 'Trade routes give 20% more.', fx: { tradeMul: 0.2 } }, agenda: ['merchant', 'Great Khan of Cathay'], pers: [6, 7, 6, 6, 4, 8, 4, 5], look: ['furhat', '#c9a040', '#2a3a6a'] },
    French: { leader: 'Louis XIV', trait: { name: 'The Sun King', desc: '+1 culture in every city.', fx: { cityCul: 1 } }, agenda: ['wonders', 'Versailles'], pers: [5, 6, 9, 5, 6, 6, 5, 5], look: ['crown', '#e2c045', '#2a3f8f'] },
    Germans: { leader: 'Frederick Barbarossa', trait: { name: 'Holy Roman Emperor', desc: 'Land units attack with +10% strength.', fx: { attackMul: 0.1 } }, agenda: ['territory', 'Imperial Crown'], pers: [8, 6, 5, 4, 6, 5, 3, 5], look: ['crown', '#e2c045', '#8a2a1a'] },
    Russians: { leader: 'Peter the Great', trait: { name: 'The Grand Embassy', desc: '+10% science.', fx: { sciMul: 0.1 } }, agenda: ['scholar', 'Window on the West'], pers: [6, 8, 5, 8, 4, 6, 6, 4], look: ['bicorne', '#1b1b1b', '#2a5a3a'] },
    Indians: { leader: 'Chandragupta', trait: { name: 'The Arthashastra', desc: '+10% gold.', fx: { goldMul: 0.1 } }, agenda: ['territory', 'Mauryan Empire'], pers: [7, 8, 5, 5, 6, 6, 3, 5], look: ['turbancrown', '#e2c045', '#c8682a'] },
    Americans: { leader: 'Theodore Roosevelt', trait: { name: 'The Big Stick', desc: 'Units in your territory get +15% defence.', fx: { homeDef: 0.15 } }, agenda: ['army', 'Rough Rider'], pers: [6, 7, 5, 6, 4, 7, 7, 6], look: ['tophat', '#3a2a1a', '#4a3a2a'] },
    Spanish: { leader: 'Philip II', trait: { name: 'The Armada', desc: 'Ships get +1 move.', fx: { shipMoves: 1 } }, agenda: ['navy', 'The Invincible Fleet'], pers: [6, 6, 6, 4, 9, 6, 9, 5], look: ['crown', '#e2c045', '#1a1a1a'] },
    Ottomans: { leader: 'Mehmed II', trait: { name: 'The Conqueror', desc: 'Gunpowder units attack with +10% more strength.', fx: { gunAtk: 0.1 } }, agenda: ['army', 'Conqueror of Cities'], pers: [9, 7, 6, 5, 6, 5, 5, 4], look: ['turban', '#f5f2ea', '#8e1d4f'] },
    Arabs: { leader: 'Saladin', trait: { name: 'Chivalrous Sultan', desc: '+1 faith in every city.', fx: { cityFaith: 1 } }, agenda: ['loyal', 'Defender of the Faithful'], pers: [7, 6, 5, 6, 9, 6, 4, 8], look: ['keffiyeh', '#f3f0e6', '#7a5a2a'] }
  },
  /* City paths (a game option): at size `size` a city chooses what it will be known for; the choice is for good. */
  CITYPATH: { size: 10, kinds: {
    scholar: { name: 'University town', desc: '+25% science and +2 culture.', sm: 0.25, cult: 2 },
    port: { name: 'Port city', desc: '+25% gold and +3 trade; ships are built 25% faster. Coastal cities only.', gm: 0.25, trade: 3, ships: 0.25, coastal: 1 },
    holy: { name: 'Holy city', desc: '+3 faith, +1 culture and 2 content citizens.', faith: 3, cult: 1, calm: 2 },
    fortress: { name: 'Fortress city', desc: 'Defenders get +50% strength, and military units are built 25% faster.', def: 0.5, mil: 0.25 },
    market: { name: 'Market town', desc: '+30% gold and +20% luxuries.', gm: 0.3, lm: 0.2 },
    industry: { name: 'Industrial town', desc: '+20% production.', pm: 0.2 }
  } },
  /* Trade goods: what each trade route carries. A city sends a luxury from its own land if it has one, otherwise a
     good of its culture (by era). A good from a foreign partner that your nation does not have itself is in fashion:
     each one counts as a luxury, up to `max`. */
  GOODS: {
    max: 2,
    culture: { classical: ['Olive oil', 'Fine pottery', 'Bronze ware', 'Marble'], european: ['Wool cloth', 'Glassware', 'Clocks', 'Printed books'], asian: ['Porcelain', 'Tea', 'Lacquerware', 'Paper'],
               babylonian: ['Incense', 'Carpets', 'Dates', 'Cotton'], tropical: ['Cocoa', 'Feathers', 'Obsidian', 'Vanilla'], celtic: ['Amber', 'Torcs', 'Mead', 'Tin'] }
  },
  /* Rivers you cross at fords and bridges (a game option): a land unit that steps onto a river with no road or ford
     needs all its moves for it. About one river tile in `every` is a ford. */
  FORDS: { every: 6 },
  /* Peace conferences: when `wars` or more wars are going on among at least `nations` nations, every `every` turns
     a conference may be called. Each side keeps the cities it took in these wars if it took more than it lost; otherwise
     it gives them back. */
  CONFERENCE: { wars: 2, nations: 3, every: 20, minWar: 10 },
  /* Sailing round the world: a ship that touches every one of `sectors` slices of longitude and comes home to one of
     its nation's cities has sailed round the world (on a flat map: from one edge to the other and back).
     The first nation earns `gold` gold and `cul` culture in that city; later ones `later` gold. */
  VOYAGE: { sectors: 12, gold: 250, cul: 120, later: 60 },
  /* Memorials: a Great General, Admiral or great person who dies or is spent is remembered in its home city:
     +`cul` culture each, counting at most `max` memorials in one city. */
  MEMORIAL: { cul: 1, max: 4, keep: 8 },
  /* The space age beyond the spaceship: the first nation to land on the Moon starts a golden age of `golden` turns. */
  ORBIT: { moonFirst: 300, moonLater: 100, golden: 10 },
  /* National parks: each park gives its city `cul` culture (`nw` more beside or on a natural wonder);
     a city with `content[0]` parks gains one content citizen, with `content[1]` a second. */
  PARKS: { cul: 2, nw: 2, content: [1, 3] },
  /* Ambassadors' letters: a rival writes about something you did lately, at most once every `gap` turns,
     with `chance` each turn after that; deeds older than `fresh` turns are forgotten. */
  LETTERS: { gap: 14, chance: 0.22, fresh: 10, keep: 40 },
  /* City nicknames, checked every `every` turns: each title goes to the one city in the world that best earns it. */
  NICKS: {
    every: 10,
    kinds: {
      scholars: { name: 'the City of Scholars', why: 'more science than any other city in the world', min: 20 },
      forge: { name: 'the Forge of Nations', why: 'more production than any other inland city', min: 25 },
      port: { name: 'the Iron Port', why: 'more production than any other city on the coast', min: 25 },
      gold: { name: 'the Golden City', why: 'more gold than any other city', min: 20 },
      wonders: { name: 'the City of Wonders', why: 'more world wonders than any other city', min: 3 },
      culture: { name: 'the City of Muses', why: 'more culture than any other city', min: 12 },
      metropolis: { name: 'the Great Metropolis', why: 'the largest city in the world', min: 14 },
      garden: { name: 'the Garden City', why: 'more national parks than any other city', min: 3 },
      holy: { name: 'the Holy City', why: 'the holy city of the faith with the most followers', min: 1 },
      market: { name: 'the Crossroads of the World', why: 'more trade routes than any other city', min: 4 },
      ancient: { name: 'the Eternal City', why: 'the oldest city still standing', min: 150 },
      stars: { name: 'the Gateway to the Stars', why: 'the city that built the most for space', min: 2 }
    }
  },
  HISTORIC: {
    Romans: { name: 'Pax Romana', cond: 'cities', n: 10, text: 'Roads and legions bind ten cities into one realm.' },
    Egyptians: { name: 'The Age of the Pyramid Builders', cond: 'wonders', n: 3, text: 'Three great works rise along the river.' },
    Chinese: { name: 'The Golden Age of the Tang', cond: 'techs', n: 30, text: 'Scholars, printers and inventors make the empire the wonder of the world.' },
    Persians: { name: 'The King of Kings', cond: 'cities', n: 9, text: 'Satraps govern nine cities in the King\u2019s name.' },
    Malians: { name: 'The Pilgrimage of Mansa Musa', cond: 'gold', n: 600, text: 'So much gold that its price falls wherever the caravans pass.' },
    English: { name: 'Rule, Britannia', cond: 'ships', n: 8, text: 'Eight warships fly the flag on every sea.' },
    Japanese: { name: 'The Meiji Restoration', cond: 'techs', n: 45, text: 'The islands open to the world and learn faster than any.' },
    Aztecs: { name: 'The Glory of Tenochtitlan', cond: 'size', n: 14, text: 'The island city on the lake grows into one of the greatest in the world.' },
    Greeks: { name: 'The Age of Pericles', cond: 'culture', n: 1500, text: 'Theatre, philosophy and temples fill the city with glory.' },
    Mongols: { name: 'The Great Khan\u2019s Empire', cond: 'captured', n: 4, text: 'Riders carry the Khan\u2019s law across the steppe and beyond.' },
    Vikings: { name: 'The Viking Age', cond: 'ships', n: 6, text: 'Longships sail to every shore.' },
    Zulus: { name: 'The Rise of Shaka', cond: 'captured', n: 3, text: 'The impis win victory after victory.' },
    Ottomans: { name: 'The Magnificent Century', cond: 'cities', n: 11, text: 'From the Golden Horn, the Sultan rules three seas.' },
    Russians: { name: 'From Sea to Sea', cond: 'cities', n: 12, text: 'Twelve cities from the western forests to the eastern ocean.' },
    Incas: { name: 'The Realm of the Four Parts', cond: 'routes', n: 4, text: 'Roads and runners bind the mountains into one realm.' },
    Arabs: { name: 'The House of Wisdom', cond: 'great', n: 4, text: 'Scholars gather from every land to translate and discover.' },
    French: { name: 'La Belle \u00c9poque', cond: 'culture', n: 2500, text: 'Paris is the capital of art and pleasure.' },
    Germans: { name: 'The Gr\u00fcnderzeit', cond: 'techs', n: 50, text: 'Factories and railways make the nation an industrial giant.' },
    Spanish: { name: 'The Empire on Which the Sun Never Sets', cond: 'cities', n: 10, text: 'Ten cities across land and sea.' },
    Indians: { name: 'The Gupta Golden Age', cond: 'followers', n: 8, text: 'Faith, mathematics and art flourish together.' },
    Koreans: { name: 'The Age of King Sejong', cond: 'great', n: 3, text: 'A new script, new instruments and new learning.' },
    Babylonians: { name: 'The Code of Hammurabi', cond: 'techs', n: 15, text: 'Laws carved in stone and stars charted by the priests.' },
    Americans: { name: 'Manifest Destiny', cond: 'cities', n: 12, text: 'Settlers push from coast to coast.' },
    Ethiopians: { name: 'The Solomonic Dynasty', cond: 'followers', n: 6, text: 'Churches carved from rock, and a faith that holds.' },
    Dutch: { name: 'The Dutch Golden Age', cond: 'routes', n: 5, text: 'Merchant fleets and painters make the Republic the richest in the world.' },
    Portuguese: { name: 'The Age of Discovery', cond: 'routes', n: 4, text: 'Navigators chart a way to every coast.' },
    Polish: { name: 'The Polish Golden Age', cond: 'culture', n: 1800, text: 'A commonwealth of nobles, scholars and astronomers.' },
    Byzantines: { name: 'The Macedonian Renaissance', cond: 'wonders', n: 3, text: 'Domes of gold rise over the Queen of Cities.' },
    Khmer: { name: 'The Builders of Angkor', cond: 'size', n: 12, text: 'Reservoirs and temples feed a great city.' },
    Celts: { name: 'The La T\u00e8ne Age', cond: 'captured', n: 2, text: 'Warriors and smiths win fame across the land.' },
    Maya: { name: 'The Classic Age', cond: 'techs', n: 20, text: 'Astronomers count the days of the world, and stone cities rise above the forest.' },
    Carthaginians: { name: 'Mistress of the Western Sea', cond: 'routes', n: 5, text: 'Carthaginian ships carry the trade of a whole sea.' },
    Vietnamese: { name: 'The Lý Dynasty', cond: 'cities', n: 8, text: 'A free kingdom from the mountains to the delta.' },
    Polynesians: { name: 'The Long Voyages', cond: 'cities', n: 8, text: 'Canoes steered by the stars settle the farthest islands.' },
    Swahili: { name: 'The Golden Age of Kilwa', cond: 'routes', n: 5, text: 'Gold, ivory and porcelain pass through the coral towns.' },
    Hungarians: { name: 'The Corvinian Renaissance', cond: 'culture', n: 1500, text: 'A royal library and a court of scholars on the Danube.' },
    Swedes: { name: 'The Age of Greatness', cond: 'great', n: 4, text: 'Scholars, generals and naturalists make the north famous.' },
    Mapuche: { name: 'The Arauco War', cond: 'captured', n: 2, text: 'Invaders learn that this land does not yield.' },
    Hittites: { name: 'The New Kingdom of Hatti', cond: 'cities', n: 8, text: 'Iron and chariots make Hatti a great kingdom.' },
    Venetians: { name: 'Queen of the Adriatic', cond: 'routes', n: 5, text: 'The lagoon city grows rich on the trade of East and West.' },
    Kush: { name: 'The Meroitic Age', cond: 'wonders', n: 2, text: 'Pyramids rise by the Nile, and the archers of Kush are feared.' },
    Brazilians: { name: 'The Tropical Belle Époque', cond: 'culture', n: 2000, text: 'Opera houses in the rainforest and music in every street.' }
  },
  /* Each world wonder a nation already holds beyond the first WONDER_FREE makes its next one WONDER_SCALE dearer, so one
     nation cannot easily take them all. */
  WONDER_SCALE: 0.06, WONDER_FREE: 3,
  /* Weather that matters: a storm at sea costs ships in open water `storm` health (`stormOld` for early galleys). */
  WEATHER: { storm: 2, stormOld: 3 },
  /* Pirates: coves appear from turn `start` once someone knows `tech`, about one per `tilesPerCove` tiles, at least
     `minDist` from any city; each sends up to `perCove` ships, one every `sail`+ turns. A cove pays `reward` times a camp. */
  PIRATES: { start: 50, tech: 'mapmaking', tilesPerCove: 2200, every: 10, minDist: 5, sail: 8, perCove: 2, loot: 15, reward: 2, raidEvery: 10, ships: ['trireme', 'trireme', 'caravel', 'privateer', 'ironclad', 'destroyer', 'destroyer'] },
  /* The daily challenge: a quick-paced game that ends after `turns` turns; the result is your score and rank. */
  DAILY: { turns: 120, pace: 250 },
  /* Scenarios: set starts on the Earth map. you: the nations the player may lead; civs: everyone in it; era: the
     starting era (as in Advanced setup); techEra: every nation also knows the technologies of eras up to this one;
     year: start in this year; cities: each nation starts with this many cities; turns: how long you have.
     Goals (k): cities, wonder (w), overseas (cities on other lands), routes, gold, tech (w), capitals (enemy capitals
     you hold), keepcap (lose your capital and you lose), score (lead the world when time runs out). */
  SCENARIOS: [
    { id: 'rome', name: 'The Rise of Rome', size: 'small', era: 1, turns: 150, you: ['Romans'], civs: ['Romans', 'Greeks', 'Egyptians', 'Persians', 'Celts', 'Babylonians'],
      blurb: 'A small city on seven hills, surrounded by older and prouder peoples. Make it the master of the Mediterranean.',
      goals: [{ k: 'cities', n: 10, text: 'Rule 10 cities' }, { k: 'wonder', w: 'colosseum', text: 'Build the Colosseum' }, { k: 'capitals', n: 1, text: 'Take an enemy capital' }] },
    { id: 'discovery', name: 'The Age of Discovery', size: 'small', era: 3, turns: 140, you: ['Portuguese', 'Spanish', 'English', 'Dutch', 'French'], civs: ['Portuguese', 'Spanish', 'English', 'Dutch', 'French', 'Aztecs', 'Incas'],
      blurb: 'The oceans are open at last. Race the other seafaring nations to the new worlds and the riches of their trade.',
      goals: [{ k: 'overseas', n: 3, text: 'Found or take 3 cities beyond your home continent' }, { k: 'routes', n: 5, text: 'Run 5 trade routes' }, { k: 'wonder', w: 'magellan', text: 'Build Magellan\u2019s Expedition' }] },
    { id: 'silkroad', name: 'The Silk Road', size: 'small', era: 1, turns: 150, you: ['Chinese', 'Persians', 'Indians', 'Arabs', 'Mongols'], civs: ['Chinese', 'Persians', 'Indians', 'Arabs', 'Mongols', 'Byzantines'],
      blurb: 'Caravans of silk, spices and ideas cross the heart of Asia. Grow rich on the road between east and west.',
      goals: [{ k: 'routes', n: 8, text: 'Run 8 trade routes' }, { k: 'gold', n: 800, text: 'Hold 800 gold' }, { k: 'wonder', w: 'marcopolo', text: 'Build Marco Polo\u2019s Embassy' }] },
    { id: 'worldwar', name: 'A World at War', size: 'small', era: 3, techEra: 4, year: 1850, cities: 5, citySize: 8, turns: 75, warAll: true, you: ['Germans', 'English', 'French', 'Russians', 'Americans', 'Japanese'], civs: ['Germans', 'English', 'French', 'Russians', 'Americans', 'Japanese'],
      blurb: 'Six industrial empires, armed and suspicious. Take two enemy capitals before the century is out, and do not lose your own.',
      goals: [{ k: 'capitals', n: 2, text: 'Hold 2 enemy capitals' }, { k: 'keepcap', n: 1, text: 'Keep your own capital' }] },
    { id: 'pyramids', name: 'The Age of the Pyramids', size: 'small', era: 0, turns: 140, you: ['Egyptians', 'Babylonians'], civs: ['Egyptians', 'Babylonians', 'Persians', 'Greeks', 'Ethiopians'],
      blurb: 'The first great kingdoms rise beside their rivers. Whose monuments will still stand when the sands have covered the rest?',
      goals: [{ k: 'wonders', n: 4, text: 'Build 4 world wonders' }, { k: 'wonder', w: 'pyramids', text: 'Build the Pyramids' }, { k: 'cities', n: 6, text: 'Rule 6 cities' }] },
    { id: 'mongols', name: 'The Mongol Storm', size: 'small', era: 2, turns: 120, cities: 3, citySize: 5, you: ['Mongols'], civs: ['Mongols', 'Chinese', 'Persians', 'Russians', 'Arabs', 'Koreans', 'Japanese'],
      blurb: 'The riders of the steppe have united under one khan. Every settled kingdom around them fears what comes next.',
      goals: [{ k: 'cities', n: 15, text: 'Rule 15 cities' }, { k: 'capitals', n: 2, text: 'Hold 2 enemy capitals' }, { k: 'keepcap', n: 1, text: 'Keep your own capital' }] },
    { id: 'coldwar', name: 'The Cold War', size: 'small', era: 3, techEra: 5, year: 1950, cities: 5, citySize: 9, turns: 50, you: ['Americans', 'Russians'], civs: ['Americans', 'Russians', 'English', 'French', 'Germans', 'Chinese', 'Japanese'],
      blurb: 'Two superpowers, each able to end the world. Win the world over without ever fighting each other.',
      goals: [{ k: 'allies', n: 3, text: 'Have 3 allies (nations or city-states)' }, { k: 'nowar', w: 'rival', text: 'Never go to war with the other superpower' }, { k: 'score', n: 1, text: 'Lead the world when time runs out' }] },
    { id: 'spacerace', name: 'The Space Race', size: 'small', era: 3, techEra: 5, year: 1955, cities: 6, citySize: 10, turns: 45, vic: { space: true }, you: ['Americans', 'Russians', 'Chinese', 'Japanese'], civs: ['Americans', 'Russians', 'Chinese', 'Japanese', 'French', 'Germans'],
      blurb: 'Rockets stand on their launch pads. The first nation to land a ship on Alpha Centauri makes history.',
      goals: [{ k: 'space', n: 1, text: 'Land the first spaceship on Alpha Centauri' }] },
    /* the strange worlds: each has a twist (engine 18z2) that changes the rules of the game */
    { id: 'asteroid', strange: 1, twist: 'asteroid', name: 'The Falling Star', size: 'small', era: 3, techEra: 5, year: 1960, cities: 5, citySize: 9, turns: 70, you: ['Americans', 'Russians', 'Chinese', 'Indians', 'Japanese', 'Brazilians'], civs: ['Americans', 'Russians', 'Chinese', 'Indians', 'Japanese', 'Brazilians'],
      blurb: 'An asteroid is falling towards Earth. Every nation can build Planetary Defence to turn it aside, but every shield spent on it is a shield not spent on yourself.',
      goals: [{ k: 'asteroid', text: 'Turn the asteroid aside before it strikes' }, { k: 'defshare', n: 25, text: 'Give a quarter of the defence yourself' }] },
    { id: 'undead', strange: 1, twist: 'undead', name: 'The Dead Walk', size: 'small', era: 2, techEra: 2, cities: 4, citySize: 6, turns: 80, you: ['French', 'Germans', 'Spanish', 'Russians', 'Polish', 'Hungarians'], civs: ['French', 'Germans', 'Spanish', 'Russians', 'Polish', 'Hungarians'],
      blurb: 'The barrows have opened, and the dead walk the land. The kingdoms of Europe must stand together, for whoever falls to the dead rises with them.',
      goals: [{ k: 'survive', n: 1, text: 'Hold out until the dead are laid to rest' }, { k: 'keepcap', n: 1, text: 'Keep your capital' }, { k: 'kills', n: 20, text: 'Destroy 20 of the dead' }] },
    { id: 'myth', strange: 1, twist: 'myth', name: 'The Age of Myth', size: 'small', era: 0, cities: 2, citySize: 3, turns: 130, you: ['Greeks', 'Egyptians', 'Babylonians', 'Vikings', 'Celts', 'Hittites'], civs: ['Greeks', 'Egyptians', 'Babylonians', 'Vikings', 'Celts', 'Hittites'],
      blurb: 'The gods walk among mortals, and monsters roam the wild. Each nation has a patron god who answers prayers paid for in faith.',
      goals: [{ k: 'cities', n: 8, text: 'Rule 8 cities' }, { k: 'wonders', n: 3, text: 'Build 3 wonders' }, { k: 'favours', n: 5, text: 'Call on your god 5 times' }] },
    { id: 'machine', strange: 1, twist: 'machine', name: 'The Last Invention', size: 'small', era: 3, techEra: 5, year: 1990, cities: 6, citySize: 11, turns: 70, you: ['Americans', 'Chinese', 'Japanese', 'Koreans', 'Indians', 'Germans'], civs: ['Americans', 'Chinese', 'Japanese', 'Koreans', 'Indians', 'Germans'],
      blurb: 'The first true artificial mind is within reach. Whoever builds it will race ahead in science, if they can keep it under control.',
      goals: [{ k: 'score', n: 1, text: 'Lead the world in score when time runs out' }, { k: 'nomachine', n: 1, text: 'Let no rogue machine stand at the end' }] },
    { id: 'iceage', strange: 1, twist: 'ice', name: 'The Long Winter', size: 'small', era: 1, techEra: 1, cities: 4, citySize: 5, turns: 100, you: ['Romans', 'Greeks', 'Persians', 'Chinese', 'Egyptians', 'Celts'], civs: ['Romans', 'Greeks', 'Persians', 'Chinese', 'Egyptians', 'Celts'],
      blurb: 'The sun grows weak. Ice creeps down from the poles, turning fields to tundra and tundra to glacier, until one day, slowly, it turns back.',
      goals: [{ k: 'survive', n: 1, text: 'Endure to the end of the long winter' }, { k: 'cities', n: 8, text: 'Rule 8 cities' }, { k: 'pop', n: 50, text: 'Have 50 citizens' }] },
    { id: 'shatter', strange: 1, twist: 'shatter', name: 'Empires of Glass', size: 'small', era: 2, techEra: 2, cities: 8, citySize: 7, turns: 100, you: ['Byzantines', 'Arabs', 'Persians', 'Mongols', 'Chinese'], civs: ['Byzantines', 'Arabs', 'Persians', 'Mongols', 'Chinese'],
      blurb: 'Five great empires, each held together by its capital alone. When a capital falls, its empire shatters into new nations.',
      goals: [{ k: 'capitals', n: 2, text: 'Hold 2 enemy capitals' }, { k: 'keepcap', n: 1, text: 'Keep your own capital' }] },
    { id: 'volcano', strange: 1, twist: 'volcano', name: 'The Sleeping Giant', size: 'small', era: 3, techEra: 3, cities: 5, citySize: 7, turns: 90, you: ['Americans', 'English', 'French', 'Spanish', 'Aztecs', 'Incas'], civs: ['Americans', 'English', 'French', 'Spanish', 'Aztecs', 'Incas'],
      blurb: 'Deep under the land, a supervolcano is waking. When it erupts it will bury the land around it in ash, darken the sky for years and raise a new island from the sea.',
      goals: [{ k: 'survive', n: 1, text: 'Live through the eruption and the years of ash' }, { k: 'island', n: 1, text: 'Found a city on the new island' }, { k: 'pop', n: 45, text: 'Have 45 citizens' }] },
    { id: 'invasion', strange: 1, twist: 'invasion', name: 'The War of the Worlds', size: 'small', era: 3, techEra: 5, year: 1950, cities: 5, citySize: 9, turns: 70, you: ['Americans', 'English', 'Russians', 'Chinese', 'French', 'Japanese'], civs: ['Americans', 'English', 'Russians', 'Chinese', 'French', 'Japanese'],
      blurb: 'Lights in the sky, and then the ships. They have come to conquer, and every army on Earth must turn to face them.',
      goals: [{ k: 'shipdown', n: 1, text: 'Bring down the invaders\u2019 ship' }, { k: 'keepcap', n: 1, text: 'Keep your capital' }] },
    { id: 'mars', strange: 1, twist: 'mars', map: 'pangaea', name: 'The Red Planet', size: 'small', era: 6, techEra: 6, year: 2000, turns: 120, you: ['Americans', 'Chinese', 'Indians', 'Russians', 'Japanese', 'Brazilians'], civs: ['Americans', 'Chinese', 'Indians', 'Russians', 'Japanese', 'Brazilians'],
      blurb: 'The first colonists land on Mars: red dust, thin air and frozen lakes. Build domes, terraform the desert and make a new world.',
      goals: [{ k: 'cities', n: 8, text: 'Found 8 domed cities' }, { k: 'green', n: 15, text: 'Terraform 15 tiles' }, { k: 'pop', n: 50, text: 'Have 50 colonists' }] }
  ],
  TWIST: {
    asteroid: { warn: 60, perNation: 1100, hitR: 4, craterR: 2, killR: 3 },
    undead: { barrows: 7, every: 3, newBarrow: 12, rise: 0.5, wightFrom: 25, clearGold: 50 },
    myth: { cost: 60, grow: 1.4, beastFaith: 15, aresTurns: 5 },
    machine: { cost: 900, sci: 0.6, upkeep: 30, risk: 0.015, riseRisk: 0.003, every: 3, wave: 2, max: 10, reward: 3 },
    ice: { step: 6, peak: 54, thaw: 64, minLat: 0.42 },
    volcano: { at: 30, warn: [12, 22, 27], blastR: 4, ashR: 3, killR: 2, winter: 20 },
    mars: { domeFood: 3, every: 5 }
  },
  /* The weekly challenge: a full-length game on a world the same for everyone that week. */
  WEEKLY: { pace: 400 },
  /* World events: contests announced `warn` turns ahead that run `lasts` turns; one every `every` turns from turn
     `start`. Entry costs fee + feeEra per world era. measure: happy, culture, prod or sci. */
  WORLD_EVENTS: { start: 80, every: 45, warn: 5, lasts: 10, fee: 30, feeEra: 20, prizeGold: 120, prizeGoldEra: 60, prizeCul: 100, prizeCulEra: 80, golden: 6,
    kinds: {
      olympics: { name: 'The Olympic Games', era: 1, measure: 'happy', desc: 'athletes from every nation compete, and each nation is judged by how content its people are.' },
      grandtour: { name: 'The Grand Tour', era: 3, measure: 'culture', desc: 'travellers tour the world and judge each nation by its culture.' },
      expedition: { name: 'The Great Scientific Expedition', era: 3, measure: 'sci', desc: 'each nation is judged by the science of its cities.' },
      exhibition: { name: 'The Great Exhibition', era: 4, measure: 'prod', desc: 'a show of the industry of nations, judged by the production of their cities.' }
    } },
  MEMORY: { half: 60, cap: 30, keep: 14 },
  PACT: { turns: 30 },
  COALITION: { from: 120, near: 0.7, scoreLead: 1.45, lasts: 80 },
  EPITHETS: { list: [
      { k: 'r', n: 2, title: 'the Cruel', why: 'burned cities to the ground' },
      { k: 'c', n: 4, title: 'the Great', why: 'conquered city after city' },
      { k: 'w', n: 3, title: 'the Builder', why: 'raised great wonders' },
      { k: 't', n: 20, title: 'the Wise', why: 'led their people to new knowledge' },
      { k: 'b', n: 15, title: 'the Bold', why: 'won battle after battle' },
      { k: 'peace', n: 60, title: 'the Peaceful', why: 'reigned long in peace' }
    ] },
  REALM: { anarchy: 'Lands of {L}', despotism: 'Realm of {L}', chiefdom: 'Tribes of {L}', monarchy: 'Kingdom of {L}', theocracy: 'Holy {L}', republic: 'Republic of {L}',
           merchant: 'Merchant Republic of {L}', autocracy: 'Empire of {L}', democracy: 'Commonwealth of {L}', communism: 'People\u2019s Republic of {L}', fascism: 'State of {L}',
           technocracy: 'Technate of {L}', federation: 'Federation of {L}', empire: 'Empire of {L}', empireAt: 12 },
  LOAN: { turns: 30, fee: 30, att: 6 },
  SIEGE: { need: 3, food: 3, unrest: 5, maxUnrest: 3, fame: 8, culture: 30 },
  RATION: { prod: 0.15, food: 1, lux: 0.5, every: 12, max: 3, fade: 10 },
  MSHIP: { lvl: 2, cul: 2, tour: 3, max: 2 },
  WRECK: { tech: 'electricity', gold: 25, goldEra: 20, treasure: 0.4, start: 5, cap: 60,
           finds: ['The Gold of the {who}', 'A Bronze Astrolabe', 'Amphorae from the Deep', 'The Captain\u2019s Chest', 'A Ship\u2019s Figurehead', 'Coins of the {who}', 'The Sunken Bell', 'A Navigator\u2019s Chart'] },
  NOTABLE: { size: 8, chance: 0.004,
    names: ['Ada', 'Bartolo', 'Celestine', 'Dmitri', 'Elif', 'Faramund', 'Gudrun', 'Hesper', 'Imre', 'Jovana', 'Kenji', 'Lucan', 'Mireille', 'Nuno', 'Oriel', 'Pell', 'Quilla', 'Rasmus', 'Saoirse', 'Tamsin', 'Ulla', 'Vasco', 'Wren', 'Xenia', 'Yusuf', 'Zora', 'Anouk', 'Bram', 'Cosima', 'Dario', 'Esme', 'Florin', 'Ines', 'Jarek', 'Leif', 'Nadia', 'Ottilie', 'Piers', 'Rosalind', 'Teodor'],
    kinds: [
      { k: 'scholar', need: 'library', v: 30, line: '{n} of {c}, a scholar, wrote a treatise read in every school', gift: '+{v} science' },
      { k: 'poet', need: 'amphitheatre', v: 25, line: '{n} of {c}, a poet, wrote verses sung across the land', gift: '+{v} culture' },
      { k: 'athlete', need: 'colosseum', turns: 8, line: '{n} of {c}, an athlete, has never been beaten', gift: 'celebrations for {t} turns' },
      { k: 'merchant', need: 'market', v: 40, line: '{n} of {c}, a merchant, made a great fortune and gave some of it away', gift: '+{v} gold' },
      { k: 'inventor', need: 'university', v: 40, line: '{n} of {c}, an inventor, built a machine that does the work of ten', gift: '+{v} shields' },
      { k: 'preacher', need: 'temple', v: 20, line: '{n} of {c}, a preacher, draws crowds wherever they go', gift: '+{v} faith' }
    ] },
  DOUBLE: { turns: 60, cut: 0.25, ai: 0.35, expose: 0.012, att: 8 },
  FLAGS: { patterns: ['plain', 'hband', 'vband', 'cross', 'saltire', 'canton', 'border', 'diagonal'],
           emblems: ['none', 'star', 'sun', 'moon', 'circle', 'diamond', 'tower', 'crown'],
           seconds: ['#f2ead8', '#1d1d1d', '#d6a531', '#2c5aa0', '#2f7a3b', '#b8322a'],
           mottos: ['Strength in unity', 'Ever onward', 'By wisdom and by courage', 'Our land, our hearth', 'Let the light shine', 'From many, one people', 'Faithful and free', 'Steady as the mountains', 'The sea is our road', 'Honour before gold', 'Work and hope', 'Fortune favours the bold'] },
  TWIN: { cul: 2, trade: 2, att: 5 },
  CAPSULE: { turns: 100, culture: 60 },
  MOONBASE: { culture: 80 },
  NAP: { turns: 30, betray: 15, grievance: 30, att: 6 },
  ARMS: { catch: 0.05, perSpy: 0.06, att: 10 },
  RESORT: { tour: 2, snowLat: 0.5 },
  CITY_ERAS: {
    'Byzantium': [[1, 'Constantinople'], [5, 'Istanbul']], 'Constantinople': [[5, 'Istanbul']], 'Edo': [[4, 'Tokyo']], 'Smyrna': [[5, 'Izmir']],
    'Lutetia': [[2, 'Paris']], 'Mediolanum': [[2, 'Milan']], 'Pataliputra': [[3, 'Patna']], 'St Petersburg': [[5, 'Leningrad'], [6, 'St Petersburg']],
    'Kiev': [[6, 'Kyiv']], 'Mumbai': [[3, 'Bombay'], [6, 'Mumbai']], 'Kolkata': [[3, 'Calcutta'], [6, 'Kolkata']], 'Beijing': [[3, 'Peking'], [6, 'Beijing']],
    'Guangzhou': [[3, 'Canton'], [6, 'Guangzhou']], 'New York': [[0, 'New Amsterdam'], [3, 'New York']], 'San Francisco': [[0, 'Yerba Buena'], [4, 'San Francisco']],
    'Seoul': [[0, 'Wiryeseong'], [2, 'Hanyang'], [5, 'Seoul']], 'Oslo': [[3, 'Christiania'], [5, 'Oslo']], 'Ankara': [[0, 'Ancyra'], [2, 'Angora'], [5, 'Ankara']],
    'Kyoto': [[0, 'Heian-ky\u014d'], [3, 'Kyoto']], 'Varanasi': [[3, 'Benares'], [6, 'Varanasi']], 'Thebes': [[3, 'Luxor']], 'Tenochtitlan': [[4, 'Mexico City']]
  },
  FIRSTS: { culture: 40, fame: 6, admire: 5, poleLat: 0.9,
    feats: {
      circum: { name: 'First around the world', text: 'to sail around the world', era: 3, hint: 'One ship must sail through every part of the map from west to east.' },
      north:  { name: 'First to the North Pole', text: 'to reach the North Pole', era: 5, hint: 'Any land unit on the polar ice at the top of the map.' },
      south:  { name: 'First to the South Pole', text: 'to reach the South Pole', era: 5, hint: 'Any land unit on the polar ice at the bottom of the map.' },
      peak:   { name: 'First to the highest peak', text: 'to climb the highest peak in the world', era: 5, hint: 'A unit standing on the highest peak (workers can climb mountains even when they are impassable).' },
      flight: { name: 'First flight', text: 'to fly', era: 5, hint: 'Move any aircraft.' }
    } },
  TERMS: { min: 20, battle: 2, city: 12, power: 10, cede: 24, rep100: 8, repMax: 1000, gpt: 2, dmz: 8, ally: 12 },
  OCCUPY: { turns: 15, cut: 0.4, puppetCut: 0.25 },
  FAIR: { every: 30, cost: 120, perRoute: 25, culture: 40, att: 5, minRoutes: 1 },
  TRIUMPH: { turns: 10, calm: 2, culture: 30 },
  WARPEACE: { perTurn: 0.5, unit: 1, city: 6, fade: 0.9, winBy: 1.6, cedeBy: 2.2, cedeRange: 8, gptMax: 12, gptTurns: 20, cooldown: 30, declMul: 0.6 },
  TECH_COST: { base: 16, per: 10, sq: 1.75, ref: 80 },     // research cost of the next tech: base + per*n + sq*n*n, on a curve for a tree of `ref` techs (spread over however many there are), scaled by game length
  NUKE: { radius: 1, fallout: 2, grievance: 120, attitude: -60, co2: 300, cityLoss: 0.5 },
  CORP: { cost: 300, every: 5, range: 12, own: 1, abroad: 2, tour: 0, host: 1, perCity: 2, max: 3 },
  /* Great disasters, announced one turn ahead (`warn`). Each turn there is a `chance` (by the random-events setting)
     that one strikes somewhere near a city. Flood Barriers protect from hurricanes and tsunamis. */
  CATASTROPHES: {
    chance: { off: 0, few: 0.015, normal: 0.03, many: 0.06 },
    volcano:   { name: 'Volcanic eruption', warn: 'Smoke rises from the mountain near {city}. Seismologists fear an eruption next turn.', desc: 'Lava and ash ruin improvements around a mountain and kill units there; the ash leaves the land fertile (+1 food) afterwards.' },
    hurricane: { name: 'Hurricane', warn: 'Sailors report a great storm gathering off {city}. It should make landfall next turn.', desc: 'Strikes a tropical coastal city: ships at sea nearby are damaged, improvements are ruined and the city may lose people. A Flood Barrier protects it.' },
    tsunami:   { name: 'Tsunami', warn: 'The sea has drawn back strangely from the shore at {city}. A great wave may follow next turn.', desc: 'Strikes a coastal city: it loses people and improvements on the shore. A Flood Barrier protects it.' }
  },
  /* Civil war: a nation of at least `minCities` cities with `share` of them in disorder or below `loyalty` loyalty for
     `turns` turns in a row splits. The unhappiest third (at most `maxShare`) form a new nation at war with it. */
  CIVILWAR: { minCities: 7, share: 0.34, loyalty: 45, turns: 3, maxShare: 0.4, cooldown: 60 },
  /* City focus: a city may specialise. Changing focus waits `wait` turns. */
  FOCUS: {
    wait: 10,
    none:     { name: 'Balanced', desc: 'No special focus.' },
    trade:    { name: 'Trade', desc: '+15% gold and +1 trade.' },
    learning: { name: 'Learning', desc: '+15% science.' },
    faith:    { name: 'Faith', desc: '+2 faith and +1 content citizen.' },
    war:      { name: 'War', desc: '+20% shields toward units, and new units start with extra experience.' },
    growth:   { name: 'Growth', desc: '+2 food.' },
    industry: { name: 'Industry', desc: '+15% shields toward buildings and wonders.' }
  },
  /* Leader succession (an optional rule): a leader reigns for `reign` turns (scaled by game length), then a successor
     takes over with a new hidden agenda. The player picks an heir, whose trait helps for `heirTurns` turns. */
  SUCCESSION: {
    reign: [70, 130], heirTurns: 30,
    HEIRS: {
      builder: { name: 'The Builder', desc: '+20% shields toward wonders and buildings.', fx: { prodMul: 0.1, wonderProd: 0.1 } },
      general: { name: 'The General', desc: '+15% shields toward units, and units heal faster.', fx: { milProd: 0.15, healFast: 1 } },
      scholar: { name: 'The Scholar', desc: '+15% science.', fx: { sciMul: 0.15 } },
      merchant:{ name: 'The Merchant', desc: '+15% gold.', fx: { goldMul: 0.15 } },
      priest:  { name: 'The Priest', desc: '+1 faith and +1 content citizen in every city.', fx: { cityFaith: 1, content: 1 } }
    },
    NAMES: {
      Maya: ['K\u02bcinich Janaab Pakal', 'Yik\u02bcin Chan K\u02bcawiil', 'Shield Jaguar', 'Bird Jaguar', 'Yax K\u02bcuk\u02bc Mo\u02bc'], Carthaginians: ['Hamilcar', 'Hannibal', 'Hasdrubal', 'Mago', 'Hanno'],
      Vietnamese: ['L\u00fd Th\u00e1i T\u1ed5', 'Tr\u1ea7n H\u01b0ng \u0110\u1ea1o', 'L\u00ea L\u1ee3i', 'L\u00ea Th\u00e1nh T\u00f4ng', 'Quang Trung'], Polynesians: ['Hotu Matu\u02bba', 'Tangiia', 'Ui-te-Rangiora', 'Kamehameha', 'P\u014dmare'],
      Swahili: ['Sulaiman', 'Ali ibn al-Hasan', 'Daud', 'Muhammad', 'Abu al-Mawahib'], Hungarians: ['Stephen I', 'Ladislaus I', 'B\u00e9la IV', 'Louis the Great', 'Maria Theresa'],
      Swedes: ['Gustav Vasa', 'Gustavus Adolphus', 'Charles XII', 'Gustav III', 'Charles XIV John'], Mapuche: ['Caupolic\u00e1n', 'Pelantaro', 'Lientur', 'Kilapan', 'Calfucur\u00e1'],
      Hittites: ['Mursili II', 'Muwatalli II', 'Hattusili III', 'Tudhaliya IV', 'Puduhepa'], Venetians: ['Pietro II Orseolo', 'Francesco Foscari', 'Andrea Gritti', 'Leonardo Don\u00e0', 'Francesco Morosini'],
      Kush: ['Piye', 'Taharqa', 'Aspelta', 'Amanishakheto', 'Natakamani'], Brazilians: ['Pedro I', 'Isabel', 'Get\u00falio Vargas', 'Juscelino Kubitschek', 'Deodoro da Fonseca'],
      Romans: ['Trajan', 'Hadrian', 'Marcus Aurelius', 'Constantine', 'Justinian'], Egyptians: ['Thutmose III', 'Ramesses II', 'Cleopatra', 'Akhenaten', 'Seti I'],
      Chinese: ['Wu of Han', 'Taizong of Tang', 'Wu Zetian', 'Kublai', 'Yongle'], Persians: ['Darius', 'Xerxes', 'Shapur', 'Khosrow', 'Abbas'],
      Malians: ['Sundiata', 'Mansa Sulayman', 'Askia Muhammad', 'Sonni Ali', 'Mansa Uli'], English: ['Victoria', 'Henry V', 'Alfred', 'Edward I', 'Anne'],
      Japanese: ['Meiji', 'Oda Nobunaga', 'Toyotomi Hideyoshi', 'Kammu', 'Suiko'], Aztecs: ['Itzcoatl', 'Ahuitzotl', 'Tizoc', 'Axayacatl', 'Cuauhtemoc'],
      Greeks: ['Gorgo', 'Alexander', 'Themistocles', 'Leonidas', 'Solon'], Mongols: ['Kublai Khan', 'Ogedei', 'Mongke', 'Batu', 'Tamerlane'],
      Vikings: ['Cnut', 'Olaf', 'Ragnar', 'Erik', 'Sigrid'], Zulus: ['Cetshwayo', 'Dingane', 'Mpande', 'Dinuzulu', 'Senzangakhona'],
      Ottomans: ['Mehmed II', 'Selim', 'Osman', 'Murad', 'Kosem'], Russians: ['Peter', 'Ivan IV', 'Alexander II', 'Elizabeth Petrovna', 'Nicholas I'],
      Incas: ['Huayna Capac', 'Tupac Inca', 'Atahualpa', 'Viracocha', 'Manco Capac'], Arabs: ['Saladin', 'al-Mamun', 'Abd al-Malik', 'Umar', 'Baybars'],
      French: ['Louis XIV', 'Charlemagne', 'Eleanor', 'Henri IV', 'Joan'], Germans: ['Frederick', 'Otto', 'Barbarossa', 'Maria Theresa', 'Wilhelm'],
      Spanish: ['Philip II', 'Charles V', 'Ferdinand', 'Alfonso X', 'Isabella II'], Indians: ['Chandragupta', 'Akbar', 'Samudragupta', 'Harsha', 'Rajaraja'],
      Koreans: ['Gwanggaeto', 'Seondeok', 'Taejo', 'Jinheung', 'Yeongjo'], Babylonians: ['Nebuchadnezzar', 'Sargon', 'Nabonidus', 'Shulgi', 'Gilgamesh'],
      Americans: ['Washington', 'Jefferson', 'Teddy Roosevelt', 'Franklin Roosevelt', 'Eisenhower'], Ethiopians: ['Ezana', 'Zara Yaqob', 'Tewodros', 'Taytu', 'Haile Selassie']
    }
  },
  /* Archaeology: battles (chance `battle` per fight to the death), destroyed cities and camps, and old villages leave
     dig sites; `ancient` per 100 land tiles are placed at the start. Once a nation knows Archaeology it can see them;
     an Archaeologist excavates one for an Artifact (a Great Work for a Museum). At most `max` sites at a time. */
  DIGS: { battle: 0.3, village: 0.35, ancient: 0.8, max: 160 },


  ERAS: ['Ancient', 'Classical', 'Medieval', 'Renaissance', 'Industrial', 'Modern', 'Information'],

  TECHS: [
    // Ancient
    { id: 'alphabet',     name: 'Alphabet',          era: 0, req: [] },
    { id: 'bronze',       name: 'Bronze Working',    era: 0, req: [] },
    { id: 'ceremonial',   name: 'Ceremonial Burial', era: 0, req: [] },
    { id: 'horse',        name: 'Horseback Riding',  era: 0, req: [] },
    { id: 'masonry',      name: 'Masonry',           era: 0, req: [] },
    { id: 'pottery',      name: 'Pottery',           era: 0, req: [] },
    { id: 'warriorcode',  name: 'Warrior Code',      era: 0, req: [] },
    { id: 'mapmaking',    name: 'Map Making',        era: 0, req: ['alphabet'] },
    { id: 'codeoflaws',   name: 'Code of Laws',      era: 0, req: ['alphabet'] },
    { id: 'writing',      name: 'Writing',           era: 0, req: ['alphabet'] },
    { id: 'wheel',        name: 'The Wheel',         era: 0, req: ['horse'] },
    // Classical
    { id: 'currency',     name: 'Currency',          era: 1, req: ['bronze'] },
    { id: 'iron',         name: 'Iron Working',      era: 1, req: ['bronze', 'warriorcode'] },
    { id: 'math',         name: 'Mathematics',       era: 1, req: ['alphabet', 'masonry'] },
    { id: 'monarchy',     name: 'Monarchy',          era: 1, req: ['ceremonial', 'codeoflaws'] },
    { id: 'literacy',     name: 'Literacy',          era: 1, req: ['writing', 'codeoflaws'] },
    { id: 'seafaring',    name: 'Seafaring',         era: 1, req: ['pottery', 'mapmaking'] },
    { id: 'mysticism',    name: 'Mysticism',         era: 1, req: ['ceremonial', 'writing'] },
    { id: 'trade',        name: 'Trade',             era: 1, req: ['pottery', 'codeoflaws', 'writing'] },
    { id: 'republic',     name: 'The Republic',      era: 1, req: ['codeoflaws', 'literacy'] },
    { id: 'philosophy',   name: 'Philosophy',        era: 1, req: ['mysticism', 'literacy'] },
    { id: 'polytheism',   name: 'Polytheism',        era: 1, req: ['horse', 'mysticism'] },
    { id: 'astronomy',    name: 'Astronomy',         era: 1, req: ['mysticism', 'math', 'calendar'] },
    { id: 'construction', name: 'Construction',      era: 1, req: ['pottery', 'currency'] },
    { id: 'engineering',  name: 'Engineering',       era: 1, req: ['wheel', 'construction'] },
    { id: 'bridgebuilding', name: 'Bridge Building', era: 1, req: ['iron', 'construction'] },
    // Medieval
    { id: 'monotheism',   name: 'Monotheism',        era: 2, req: ['philosophy', 'polytheism'] },
    { id: 'feudalism',    name: 'Feudalism',         era: 2, req: ['monarchy', 'warriorcode'] },
    { id: 'chivalry',     name: 'Chivalry',          era: 2, req: ['feudalism', 'horse'] },
    { id: 'banking',      name: 'Banking',           era: 2, req: ['trade', 'republic'] },
    { id: 'university',   name: 'University',        era: 2, req: ['astronomy', 'philosophy'] },
    { id: 'navigation',   name: 'Navigation',        era: 2, req: ['seafaring', 'optics'] },
    { id: 'physics',      name: 'Physics',           era: 2, req: ['literacy', 'navigation'] },
    { id: 'medicine',     name: 'Medicine',          era: 2, req: ['philosophy', 'trade'] },
    { id: 'invention',    name: 'Invention',         era: 2, req: ['literacy', 'bridgebuilding'] },
    { id: 'theology',     name: 'Theology',          era: 2, req: ['feudalism', 'monotheism'] },
    // Renaissance
    { id: 'gunpowder',    name: 'Gunpowder',         era: 3, req: ['invention', 'iron'] },
    { id: 'magnetism',    name: 'Magnetism',         era: 3, req: ['iron', 'physics'] },
    { id: 'theoryofgravity', name: 'Theory of Gravity', era: 3, req: ['astronomy', 'university'] },
    { id: 'democracy',    name: 'Democracy',         era: 3, req: ['banking', 'invention', 'printingpress'] },
    { id: 'economics',    name: 'Economics',         era: 3, req: ['banking', 'university', 'guilds'] },
    { id: 'chemistry',    name: 'Chemistry',         era: 3, req: ['university', 'medicine'] },
    { id: 'leadership',   name: 'Leadership',        era: 3, req: ['chivalry', 'gunpowder'] },
    // Industrial
    { id: 'metallurgy',   name: 'Metallurgy',        era: 4, req: ['gunpowder', 'university'] },
    { id: 'steamengine',  name: 'Steam Engine',      era: 4, req: ['physics', 'invention'] },
    { id: 'railroad',     name: 'Railroad',          era: 4, req: ['bridgebuilding', 'steamengine'] },
    { id: 'conscription', name: 'Conscription',      era: 4, req: ['democracy', 'rifling'] },
    { id: 'tactics',      name: 'Tactics',           era: 4, req: ['conscription', 'leadership'] },
    { id: 'industrialization', name: 'Industrialization', era: 4, req: ['railroad', 'banking'] },
    { id: 'electricity',  name: 'Electricity',       era: 4, req: ['metallurgy', 'magnetism'] },
    { id: 'explosives',   name: 'Explosives',        era: 4, req: ['gunpowder', 'chemistry'] },
    { id: 'thecorporation', name: 'The Corporation', era: 4, req: ['economics', 'industrialization'] },
    { id: 'refining',     name: 'Refining',          era: 4, req: ['chemistry', 'thecorporation'] },
    { id: 'steel',        name: 'Steel',             era: 4, req: ['electricity', 'industrialization'] },
    { id: 'electronics',  name: 'Electronics',       era: 4, req: ['thecorporation', 'electricity'] },
    { id: 'sanitation',   name: 'Sanitation',        era: 4, req: ['engineering', 'medicine'] },
    { id: 'atomictheory', name: 'Atomic Theory',     era: 4, req: ['theoryofgravity', 'physics'] },
    { id: 'archaeology',  name: 'Archaeology',       era: 4, req: ['economics', 'chemistry'] },
    // Modern
    { id: 'combustion',   name: 'Combustion',        era: 5, req: ['refining', 'explosives'] },
    { id: 'automobile',   name: 'Automobile',        era: 5, req: ['combustion', 'steel'] },
    { id: 'flight',       name: 'Flight',            era: 5, req: ['combustion', 'theoryofgravity'] },
    { id: 'radio',        name: 'Radio',             era: 5, req: ['flight', 'electronics'] },
    { id: 'machinetools', name: 'Machine Tools',     era: 5, req: ['steel', 'tactics'] },
    { id: 'massproduction', name: 'Mass Production', era: 5, req: ['automobile', 'thecorporation'] },
    { id: 'refrigeration', name: 'Refrigeration',    era: 5, req: ['electricity', 'sanitation'] },
    { id: 'advancedflight', name: 'Advanced Flight', era: 5, req: ['radio', 'machinetools'] },
    { id: 'amphibiouswarfare', name: 'Amphibious Warfare', era: 5, req: ['navigation', 'tactics'] },
    { id: 'mobilewarfare', name: 'Mobile Warfare',   era: 5, req: ['automobile', 'tactics'] },
    { id: 'espionage',    name: 'Espionage',         era: 5, req: ['democracy', 'tactics'] },
    { id: 'nuclearfission', name: 'Nuclear Fission', era: 5, req: ['atomictheory', 'massproduction'] },
    { id: 'nuclearpower', name: 'Nuclear Power',     era: 5, req: ['nuclearfission', 'electronics'] },
    { id: 'miniaturization', name: 'Miniaturization', era: 5, req: ['machinetools', 'electronics'] },
    { id: 'computers',    name: 'Computers',         era: 5, req: ['miniaturization', 'massproduction'] },
    { id: 'rocketry',     name: 'Rocketry',          era: 5, req: ['advancedflight', 'nuclearfission'] },
    { id: 'recycling',    name: 'Recycling',         era: 5, req: ['massproduction', 'democracy'] },
    { id: 'geneticeng',   name: 'Genetic Engineering', era: 5, req: ['medicine', 'thecorporation'] },
    { id: 'combinedarms', name: 'Combined Arms',     era: 5, req: ['mobilewarfare', 'advancedflight'] },
    { id: 'robotics',     name: 'Robotics',          era: 5, req: ['mobilewarfare', 'computers'] },
    { id: 'laser',        name: 'Laser',             era: 5, req: ['massproduction', 'nuclearpower'] },
    { id: 'spaceflight',  name: 'Space Flight',      era: 5, req: ['computers', 'rocketry'] },
    { id: 'plastics',     name: 'Plastics',          era: 5, req: ['refining', 'spaceflight'] },
    { id: 'superconductor', name: 'Superconductors', era: 5, req: ['nuclearpower', 'laser'] },
    { id: 'stealth',      name: 'Stealth',           era: 5, req: ['superconductor', 'robotics'] },
    { id: 'fusionpower',  name: 'Fusion Power',      era: 5, req: ['nuclearpower', 'superconductor'] },
    // added with the wider tree: side branches that each bring a wonder or a lasting bonus
    { id: 'calendar',     name: 'Calendar',          era: 0, req: ['ceremonial', 'pottery'] },
    { id: 'drama',        name: 'Drama and Poetry',  era: 1, req: ['literacy', 'ceremonial'] },
    { id: 'civilservice', name: 'Civil Service',     era: 2, req: ['monarchy', 'literacy'] },
    { id: 'architecture', name: 'Architecture',      era: 2, req: ['construction', 'math'] },
    { id: 'guilds',       name: 'Guilds',            era: 2, req: ['currency', 'feudalism'] },
    { id: 'printingpress',name: 'Printing Press',    era: 3, req: ['theology', 'invention'] },
    { id: 'humanism',     name: 'Humanism',          era: 3, req: ['printingpress', 'philosophy'] },
    { id: 'acoustics',    name: 'Acoustics',         era: 3, req: ['architecture', 'physics'] },
    { id: 'absolutism',   name: 'Absolutism',        era: 3, req: ['civilservice', 'banking'] },
    { id: 'militaryscience', name: 'Military Science', era: 4, req: ['leadership', 'chemistry'] },
    { id: 'naturalhistory', name: 'Natural History', era: 4, req: ['archaeology', 'humanism'] },
    { id: 'massmedia',    name: 'Mass Media',        era: 5, req: ['radio', 'electronics'] },
    { id: 'globalization',name: 'Globalization',     era: 5, req: ['computers', 'thecorporation'] },
    { id: 'particlephysics', name: 'Particle Physics', era: 5, req: ['nuclearpower', 'computers'] },
    // the Information Age
    { id: 'ai',           name: 'Artificial Intelligence', era: 6, req: ['computers', 'robotics'] },
    { id: 'renewables',   name: 'Renewable Energy',  era: 6, req: ['recycling', 'superconductor'] },
    { id: 'socialmedia',  name: 'Social Media',      era: 6, req: ['massmedia', 'globalization'] },
    { id: 'genomics',     name: 'Genomics',          era: 6, req: ['geneticeng', 'computers'] },
    { id: 'quantum',      name: 'Quantum Computing', era: 6, req: ['particlephysics', 'ai'] },
    { id: 'nanotech',     name: 'Nanotechnology',    era: 6, req: ['plastics', 'superconductor'] },
    { id: 'smartmaterials', name: 'Smart Materials', era: 6, req: ['nanotech', 'renewables'] },
    { id: 'autonomous',   name: 'Autonomous Systems', era: 6, req: ['ai', 'stealth'] },
    { id: 'directedenergy', name: 'Directed Energy', era: 6, req: ['laser', 'fusionpower'] },
    { id: 'cybernetics',  name: 'Cybernetics',       era: 6, req: ['ai', 'genomics'] },
    { id: 'nanotubes',    name: 'Carbon Nanotubes',  era: 6, req: ['nanotech', 'spaceflight'] },
    { id: 'climateeng',   name: 'Climate Engineering', era: 6, req: ['smartmaterials', 'quantum'] },
    { id: 'archery',      name: 'Archery',           era: 0, req: [] },
    { id: 'optics',       name: 'Optics',            era: 2, req: ['astronomy', 'seafaring'] },
    { id: 'rifling',      name: 'Rifling',           era: 4, req: ['metallurgy', 'militaryscience'] },
    { id: 'ballistics',   name: 'Ballistics',        era: 4, req: ['metallurgy', 'physics'] },
    { id: 'telegraph',    name: 'Telegraph',         era: 4, req: ['electricity'] },
    { id: 'vaccines',     name: 'Vaccines',          era: 4, req: ['sanitation', 'chemistry'] },
    { id: 'radar',        name: 'Radar',             era: 5, req: ['radio'] }
  ],

  /* What each technology is, in a line, for the tech tree and the Civilopedia. */
  TECH_DESC: {
    archery: 'Bows, arrows and the first armies that strike from afar.', optics: 'Lenses and telescopes: seeing further than the eye.',
    rifling: 'Spiralled barrels: guns that hit what they aim at.', ballistics: 'The science of the shell\u2019s flight: guns that reach further.',
    telegraph: 'Messages along wires, faster than any rider.', vaccines: 'Training the body to beat disease before it strikes.',
    radar: 'Radio echoes that see aircraft and ships beyond the horizon.',
    ai: 'Machines that learn and reason.', renewables: 'Power from the sun, the wind and the tides.', socialmedia: 'Everyone talks to everyone, all the time.',
    genomics: 'Reading and rewriting the code of life.', quantum: 'Computers built on the strangeness of the very small.', nanotech: 'Engineering one atom at a time.',
    smartmaterials: 'Materials that sense, heal and change shape.', autonomous: 'Vehicles and machines that need no driver.', directedenergy: 'Weapons and tools of focused energy.',
    cybernetics: 'Where living things and machines meet.', nanotubes: 'Fibres a hundred times stronger than steel.', climateeng: 'Repairing the climate on a planetary scale.',
    alphabet: 'Letters for sounds: the start of every written record.', bronze: 'The first strong metal, for weapons, tools and statues.',
    ceremonial: 'Rites for the dead, and the first priests.', horse: 'Taming horses to carry riders.', masonry: 'Cut stone, stacked to last.',
    pottery: 'Fired clay to store grain and water.', warriorcode: 'Discipline and the bow: a warrior class.', mapmaking: 'Charting coasts so boats can find their way home.',
    codeoflaws: 'Written laws that apply to all.', writing: 'Keeping knowledge beyond one lifetime.', wheel: 'Carts and chariots.',
    currency: 'Coins of agreed value make trade easy.', iron: 'Iron tools and swords, harder and cheaper than bronze.', math: 'Numbers for building, trade and siegecraft.',
    monarchy: 'One ruler, a court and a crown.', literacy: 'Reading spreads beyond the priests and scribes.', seafaring: 'Sailing the open coast and building safe harbours.',
    mysticism: 'Spirits and omens: faith becomes a source of comfort.', trade: 'Caravans and markets tie distant cities together.', republic: 'Citizens choose their own leaders.',
    philosophy: 'Asking why: the beginning of ethics and logic.', polytheism: 'Many gods, many temples and many festivals.', astronomy: 'Watching the sky to keep calendars and steer ships.',
    construction: 'Concrete, arches and great public buildings.', engineering: 'Levers, pulleys and the art of building big.', bridgebuilding: 'Spanning rivers so roads and armies can cross.',
    monotheism: 'One god, great cathedrals and organised churches.', feudalism: 'Lords, vassals and armies of pikes.', chivalry: 'Armoured knights and a code of honour.',
    banking: 'Loans and credit let wealth grow.', university: 'Scholars gather to teach and argue.', navigation: 'Compass and charts for the open ocean.',
    physics: 'The laws of motion, put to work in mills and machines.', medicine: 'Treating the sick with study instead of superstition.', invention: 'Clockwork, the printing press and clever machines.',
    theology: 'Faith studied and written down; churches grow rich and powerful.', gunpowder: 'Explosive powder changes war forever.', magnetism: 'The compass needle and better ships.',
    theoryofgravity: 'One law for apples and planets.', democracy: 'Government by the people, through elected assemblies.', economics: 'The study of markets, prices and wealth.',
    chemistry: 'Elements and reactions, from alchemy to science.', leadership: 'Professional officers and drilled armies.', metallurgy: 'Better alloys for cannon and armour.',
    steamengine: 'Steam power for pumps, mills and ships.', railroad: 'Iron rails carry goods and armies across the land.', conscription: 'Whole nations under arms.',
    tactics: 'Fast cavalry and flexible armies.', industrialization: 'Factories and mass production, and smoke over the cities.', electricity: 'Power through wires.',
    explosives: 'Dynamite for mines, canals and war.', thecorporation: 'Companies bigger than many kingdoms.', refining: 'Turning crude oil into fuel.',
    steel: 'Strong, cheap metal for ships, bridges and towers.', electronics: 'Valves and circuits.', sanitation: 'Clean water and sewers: cities can grow huge.',
    atomictheory: 'Everything is made of atoms.', archaeology: 'Digging up the past with care and method.', combustion: 'The internal combustion engine.',
    automobile: 'Cars, tanks and the end of the horse.', flight: 'Powered aircraft take to the sky.', radio: 'Voices across the world in an instant.',
    machinetools: 'Precise machines that make machines.', massproduction: 'Assembly lines make goods cheap and plentiful.', refrigeration: 'Fresh food all year round.',
    advancedflight: 'Bigger aircraft that fly further.', amphibiouswarfare: 'Landing armies from the sea.', mobilewarfare: 'Armoured columns and lightning war.',
    espionage: 'Professional spies and secret services.', nuclearfission: 'Splitting the atom: the most terrible weapon ever made.', nuclearpower: 'Splitting atoms to make electricity.',
    miniaturization: 'Ever smaller machines and offshore engineering.', computers: 'Machines that calculate and remember.', rocketry: 'Rockets for missiles, and one day for space.',
    recycling: 'Using things again to cut waste.', geneticeng: 'Rewriting the code of life.', combinedarms: 'Air, land and sea fighting as one.',
    robotics: 'Machines that work on their own.', laser: 'Light, focused into a precise tool.', spaceflight: 'Rockets that reach orbit, and beyond.',
    plastics: 'Light, strong materials for space.', calendar: 'Counting days and seasons: when to sow and when to feast.', drama: 'Plays, poems and festivals that bind a people together.',
    civilservice: 'Officials chosen for merit run the state.', architecture: 'Domes, arches and buildings meant to last.', guilds: 'Crafts organised, with masters, apprentices and standards.',
    printingpress: 'Books for everyone: ideas spread faster than ever.', humanism: 'Learning centred on people, art and the classics.', acoustics: 'Halls built to carry music and voices.',
    absolutism: 'One crown over every court and province.', militaryscience: 'War studied as a science: staffs, maps and drill.', naturalhistory: 'Collecting and ordering the whole of nature.',
    massmedia: 'Newspapers, radio and film reach every home.', globalization: 'One world market, one web of trade and ideas.', particlephysics: 'Smashing atoms to find what everything is made of.', superconductor: 'Electricity without resistance.', stealth: 'Aircraft that radar cannot see.', fusionpower: 'The power of the sun, harnessed at last.'
  },
  /* A lasting bonus some technologies give, beyond what they unlock (fx keys as for policies). */
  TECH_BONUS: {
    optics:        { desc: 'Ships see 1 tile further.', fx: { shipSight: 1 } },
    ballistics:    { desc: 'Catapults, trebuchets and cannons can fire from 2 tiles away.', fx: { siegeRange: 1 } },
    telegraph:     { desc: 'Spy missions take a quarter less time, and new governors settle in twice as fast.', fx: { spyFast: 1, govFast: 1 } },
    vaccines:      { desc: 'No more plague in your cities.', fx: { noPlague: 1 } },
    radar:         { desc: 'Your cities see 4 tiles around them.', fx: { radar: 1 } },
    socialmedia:   { desc: '+1 culture in every city.', fx: { cityCul: 1 } },
    quantum:       { desc: '+10% science in every city.', fx: { sciMul: 0.1 } },
    renewables:    { desc: '+5% shields in every city.', fx: { prodMul: 0.05 } },
    alphabet:      { desc: '+1 science in your capital.', fx: { capSci: 1 } },
    mysticism:     { desc: 'Temples make 1 more citizen content.', fx: { templeContent: 1 } },
    polytheism:    { desc: '+1 faith from every Temple.', fx: { templeFaith: 1 } },
    astronomy:     { desc: '+5% science in every city.', fx: { sciMul: 0.05 } },
    engineering:   { desc: 'Workers build everything 25% faster.', fx: { workMul: 0.25 } },
    bridgebuilding:{ desc: 'Roads on river tiles give +1 trade; cities on a river get +1 shield.', fx: { riverRoadT: 1, riverCityP: 1 } },
    physics:       { desc: '+5% shields in every city.', fx: { prodMul: 0.05 } },
    medicine:      { desc: 'Units heal 1 more point a turn. With an Aqueduct, cities no longer suffer plague.', fx: { healPlus: 1 } },
    theology:      { desc: '+1 faith in every city.', fx: { cityFaith: 1 } },
    chemistry:     { desc: 'Mines give +1 shield.', fx: { mineP: 1 } },
    nuclearfission:{ desc: 'Deterrence: rivals are a third less likely to declare war on you.', fx: { deter: 1 } },
    laser:         { desc: '+5% science in every city.', fx: { sciMul: 0.05 } },
    fusionpower:   { desc: '+10% shields in every city.', fx: { prodMul: 0.1 } },
    calendar:      { desc: '+1 food in your capital.', fx: { capFood: 1 } },
    drama:         { desc: '+1 culture in every city.', fx: { cityCul: 1 } },
    civilservice:  { desc: 'Two more cities before your empire grows unhappy with its size.', fx: { empireFree: 2 } },
    guilds:        { desc: '+5% gold in every city.', fx: { goldMul: 0.05 } },
    printingpress: { desc: '+5% science in every city.', fx: { sciMul: 0.05 } },
    humanism:      { desc: 'Great people come 10% faster.', fx: { gpMul: 0.1 } },
    absolutism:    { desc: 'Buying costs 10% less.', fx: { buyDisc: 0.1 } },
    militaryscience: { desc: 'Upgrading units costs a quarter less.', fx: { upgradeCost: 0.75 } },
    globalization: { desc: 'Trade routes give +1 trade each.', fx: { routeBonus: 1 } },
    particlephysics: { desc: '+5% science in every city.', fx: { sciMul: 0.05 } }
  },
  /* Other things a technology changes that the tech tree should mention. */
  TECH_NOTES: {
    mapmaking: 'Ships let you cross the sea to settle and meet other nations; barbarians can now raid by sea too.',
    trade: 'Caravans can open trade routes between cities.',
    monarchy: 'Despots who learn it in the Medieval era or later become monarchs.',
    railroad: 'Workers can lay railroads, and your cities count as railway stations.',
    metallurgy: 'The Great Wall stops working for its owner.',
    industrialization: 'Factories bring pollution: big cities start to foul their land.',
    automobile: 'Cars add more pollution.', massproduction: 'Mass production adds more pollution.',
    electricity: 'Tourism +25%.', radio: 'Tourism +25%.', computers: 'Tourism +50%.',
    archaeology: 'You can see dig sites on the map.', spaceflight: 'Once anyone builds the Apollo Program, you can join the space race.',
    refining: 'Oil is found on land and under shallow seas.'
  },

  /* kind: foot | horse | siege | tank | settler | worker | caravan | explorer | diplomat | ship | air
     cap = land cargo for ships, aircap = aircraft a carrier holds, fuel = turns an aircraft may stay aloft (0 = unlimited).
     up = replaced by (obsolete). civ + replaces = a nation's unique unit. */
  UNITS: {
    settlers:   { name: 'Settlers',     tech: null,           cost: 30,  a: 0,  d: 1,  m: 1,  kind: 'settler', art: 'settlers' },
    workers:    { name: 'Workers',      tech: null,           cost: 20,  a: 0,  d: 1,  m: 1,  kind: 'worker',  art: 'worker', up: 'engineers' },
    engineers:  { name: 'Engineers',    tech: 'explosives',   cost: 40,  a: 0,  d: 2,  m: 2,  kind: 'worker',  art: 'engineers', work: 2 },
    caravan:    { name: 'Caravan',      tech: 'trade',        cost: 40,  a: 0,  d: 1,  m: 1,  kind: 'caravan', art: 'caravan', up: 'freight' },
    freight:    { name: 'Freight',      tech: 'thecorporation', cost: 60, a: 0, d: 1,  m: 2,  kind: 'caravan', art: 'freight' },
    archaeologist: { name: 'Archaeologist', tech: 'archaeology', cost: 50, a: 0, d: 1, m: 2, kind: 'archaeologist', art: 'explorer', digs: 3 },
    explorer:   { name: 'Explorer',     tech: 'seafaring',    cost: 20,  a: 0,  d: 1,  m: 3,  kind: 'explorer', art: 'early_explorer', allTerrain: 1 },
    /* Great People are born, never built */
    gscientist: { name: 'Great Scientist', tech: 'nobuild', cost: 0, a: 0, d: 1, m: 1, kind: 'great', art: 'emissary', gp: 'science' },
    gprophet:   { name: 'Great Prophet',   tech: 'nobuild', cost: 0, a: 0, d: 1, m: 1, kind: 'great', art: 'leader', gp: 'faith' },
    zombie:     { name: 'Walking Dead',    tech: 'nobuild', cost: 0, a: 3, d: 2, m: 1, kind: 'foot', art: 'zombie', undead: 1, hunter: 1 },
    wight:      { name: 'Wight',           tech: 'nobuild', cost: 0, a: 6, d: 5, m: 2, kind: 'foot', art: 'wight', undead: 1, hunter: 1 },
    minotaur:   { name: 'Minotaur',        tech: 'nobuild', cost: 0, a: 4, d: 3, m: 1, kind: 'foot', art: 'minotaur', beast: 1 },
    cyclops:    { name: 'Cyclops',         tech: 'nobuild', cost: 0, a: 6, d: 2, m: 1, kind: 'foot', art: 'cyclops', beast: 1 },
    drone:      { name: 'Machine Drone',   tech: 'nobuild', cost: 0, a: 16, d: 10, m: 4, kind: 'tank', art: 'drone', machine: 1, hunter: 1, hover: 1 },
    core:       { name: 'Machine Core',    tech: 'nobuild', cost: 0, a: 0, d: 18, m: 0, kind: 'tank', art: 'core', machine: 1, hunter: 1, still: 1 },
    saucer:     { name: 'Saucer',          tech: 'nobuild', cost: 0, a: 14, d: 10, m: 4, kind: 'tank', art: 'saucer', alien: 1, hover: 1 },
    mothership: { name: 'Mothership',      tech: 'nobuild', cost: 0, a: 0, d: 16, m: 0, kind: 'tank', art: 'mothership', alien: 1, mother: 1, hover: 1 },
    missionary: { name: 'Missionary',      tech: 'nobuild', cost: 0, a: 0, d: 1, m: 2, kind: 'missionary', art: 'migrants' },
    gartist:    { name: 'Great Artist',    tech: 'nobuild', cost: 0, a: 0, d: 1, m: 1, kind: 'great', art: 'operative', gp: 'culture', work: 'art' },
    gwriter:    { name: 'Great Writer',    tech: 'nobuild', cost: 0, a: 0, d: 1, m: 1, kind: 'great', art: 'emissary', gp: 'culture', work: 'writing' },
    gmusician:  { name: 'Great Musician',  tech: 'nobuild', cost: 0, a: 0, d: 1, m: 1, kind: 'great', art: 'operative', gp: 'culture', work: 'music' },
    gmerchant:  { name: 'Great Merchant',  tech: 'nobuild', cost: 0, a: 0, d: 1, m: 2, kind: 'great', art: 'explorer', gp: 'gold' },
    gengineer:  { name: 'Great Engineer',  tech: 'nobuild', cost: 0, a: 0, d: 1, m: 1, kind: 'great', art: 'migrants', gp: 'production' },
    gadmiral:   { name: 'Great Admiral',   tech: 'nobuild', cost: 0, a: 0, d: 2, m: 5, kind: 'ship', art: 'galleon', gp: 'navy', admiral: 1 },
    ggeneral:   { name: 'Great General',   tech: 'nobuild', cost: 0, a: 0, d: 2, m: 2, kind: 'great', art: 'leader', gp: 'war' },
    diplomat:   { name: 'Diplomat',     tech: 'writing',      cost: 30,  a: 0,  d: 1,  m: 2,  kind: 'diplomat', art: 'diplomat', up: 'spy' },
    spy:        { name: 'Spy',          tech: 'espionage',    cost: 30,  a: 0,  d: 2,  m: 3,  kind: 'diplomat', art: 'spy', spy: 1 },

    warrior:    { name: 'Warriors',     tech: null,           cost: 10,  a: 1,  d: 1,  m: 1,  kind: 'foot',  art: 'warriors', up: 'pikeman' },
    archer:     { name: 'Archers',      tech: 'archery',      cost: 30,  a: 3,  d: 2,  m: 1,  kind: 'foot',  art: 'archers', up: 'crossbowman' },
    spearman:   { name: 'Spearmen',     tech: 'bronze',       cost: 20,  a: 1,  d: 2,  m: 1,  kind: 'foot',  art: 'phalanx', up: 'pikeman' },
    horseman:   { name: 'Horsemen', res: 'horses',     tech: 'horse',        cost: 20,  a: 2,  d: 1,  m: 2,  kind: 'horse', art: 'horsemen', up: 'knight', mounted: 1 },
    chariot:    { name: 'Chariots', res: 'horses',     tech: 'wheel',        cost: 30,  a: 3,  d: 1,  m: 2,  kind: 'horse', art: 'chariot', up: 'knight', mounted: 1 },
    swordsman:  { name: 'Swordsmen', res: 'iron',    tech: 'iron',         cost: 40,  a: 4,  d: 2,  m: 1,  kind: 'foot',  art: 'gladiators', up: 'musketman' },
    catapult:   { name: 'Catapult',     tech: 'math',         cost: 40,  a: 6,  d: 1,  m: 1,  kind: 'siege', art: 'catapult', up: 'trebuchet' },
    pikeman:    { name: 'Pikemen',      tech: 'feudalism',    cost: 30,  a: 1,  d: 2,  m: 1,  kind: 'foot',  art: 'pikemen', up: 'musketman', anti: 1 },
    knight:     { name: 'Knights', res: 'horses',      tech: 'chivalry',     cost: 40,  a: 4,  d: 2,  m: 2,  kind: 'horse', art: 'knights', up: 'dragoon', mounted: 1 },
    crusader:   { name: 'Crusaders', res: 'horses',    tech: 'monotheism',   cost: 40,  a: 5,  d: 1,  m: 2,  kind: 'horse', art: 'crusaders', up: 'dragoon', mounted: 1 },
    musketman:  { name: 'Musketeers',   tech: 'gunpowder',    cost: 30,  a: 3,  d: 3,  m: 1,  kind: 'foot',  art: 'musketeers', up: 'rifleman', gun: 1 },
    dragoon:    { name: 'Dragoons', res: 'horses',     tech: 'leadership',   cost: 50,  a: 5,  d: 1,  m: 2,  kind: 'horse', art: 'dragoons', up: 'cavalry', mounted: 1, gun: 1 },
    cannon:     { name: 'Cannon', res: 'saltpeter',       tech: 'metallurgy',   cost: 40,  a: 8,  d: 1,  m: 1,  kind: 'siege', art: 'cannon', up: 'artillery', gun: 1 },
    rifleman:   { name: 'Riflemen',     tech: 'rifling',      cost: 40,  a: 5,  d: 4,  m: 1,  kind: 'foot',  art: 'riflemen', up: 'infantry', gun: 1 },
    cavalry:    { name: 'Cavalry', res: 'horses',      tech: 'tactics',      cost: 60,  a: 8,  d: 3,  m: 2,  kind: 'horse', art: 'cavalry', up: 'tank', mounted: 1, gun: 1 },
    infantry:   { name: 'Infantry',     tech: 'machinetools', cost: 50,  a: 6,  d: 6,  m: 1,  kind: 'foot',  art: 'alpine_troops', up: 'mechinf', gun: 1 },
    artillery:  { name: 'Artillery', res: 'saltpeter',    tech: 'machinetools', cost: 50,  a: 10, d: 1,  m: 1,  kind: 'siege', art: 'artillery', up: 'howitzer', gun: 1 },
    tank:       { name: 'Tanks', res: 'oil',        tech: 'automobile',   cost: 70,  a: 9,  d: 5,  m: 2,  kind: 'tank',  art: 'sherman', up: 'armor', gun: 1 },
    marines:    { name: 'Marines',      tech: 'amphibiouswarfare', cost: 60, a: 8, d: 5, m: 1, kind: 'foot', art: 'marines', amphibious: 1, gun: 1 },
    mechinf:    { name: 'Mech. Infantry', res: 'rubber', tech: 'mobilewarfare', cost: 50, a: 6, d: 7,  m: 3,  kind: 'tank',  art: 'mech_inf', gun: 1 },
    armor:      { name: 'Armor', res: 'oil',        tech: 'mobilewarfare', cost: 80, a: 12, d: 6,  m: 3,  kind: 'tank',  art: 'armor', gun: 1 },
    // units added to fill the gaps between eras
    crossbowman: { name: 'Crossbowmen', tech: 'feudalism', cost: 35, a: 5, d: 2, m: 1, kind: 'foot', art: 'arbalests', up: 'musketman' },
    trebuchet:  { name: 'Trebuchet',    tech: 'architecture', cost: 50, a: 8, d: 1, m: 1, kind: 'siege', art: 'catapult', up: 'cannon' },
    privateer:  { name: 'Privateer',    tech: 'navigation',   cost: 45, a: 3, d: 2, m: 4, kind: 'ship', art: 'frigate', cap: 1, up: 'ironclad' },
    machinegun: { name: 'Machine Gun',  tech: 'militaryscience', cost: 45, a: 2, d: 6, m: 1, kind: 'foot', art: 'line_infantry', up: 'infantry', gun: 1 },
    antitank:   { name: 'Anti-Tank Gun', tech: 'combinedarms', cost: 50, a: 5, d: 6, m: 1, kind: 'foot', art: 'alpine_troops', antiTank: 2, gun: 1, up: 'mechinf', desc: 'Doubles its defence against tanks.' },
    drone:      { name: 'Drone',        tech: 'robotics',     cost: 70, a: 8, d: 3, m: 10, kind: 'air', art: 'fighter', fuel: 1 },
    specialforces: { name: 'Special Forces', tech: 'stealth', cost: 80, a: 10, d: 7, m: 2, kind: 'foot', art: 'marksman', gun: 1, allTerrain: 1 },
    combatrobot: { name: 'Combat Robot', res: 'uranium', tech: 'fusionpower', cost: 140, a: 20, d: 14, m: 3, kind: 'tank', art: 'heavy_tank', gun: 1 },
    // unique units of the nations added later
    seabeggar:  { name: 'Sea Beggar',   civ: 'Dutch',      replaces: 'privateer', tech: 'navigation', cost: 45, a: 4, d: 3, m: 5, kind: 'ship', art: 'frigate', cap: 1, up: 'ironclad' },
    nau:        { name: 'Nau',          civ: 'Portuguese', replaces: 'caravel',   tech: 'navigation', cost: 40, a: 2, d: 2, m: 4, kind: 'ship', art: 'caravel', cap: 4, up: 'galleon' },
    wingedhussar: { name: 'Winged Hussar', res: 'horses', civ: 'Polish', replaces: 'dragoon', tech: 'leadership', cost: 50, a: 6, d: 2, m: 3, kind: 'horse', art: 'uhlan', up: 'cavalry', mounted: 1 },
    cataphract: { name: 'Cataphract', res: 'horses', civ: 'Byzantines', replaces: 'knight', tech: 'chivalry', cost: 45, a: 5, d: 3, m: 2, kind: 'horse', art: 'knights', up: 'dragoon', mounted: 1 },
    domrey:     { name: 'Domrey',       civ: 'Khmer',      replaces: 'catapult',  tech: 'math', cost: 45, a: 7, d: 2, m: 1, kind: 'siege', art: 'elephants', up: 'trebuchet' },
    // filling the gaps
    slinger:    { name: 'Slinger',      tech: null,           cost: 15,  a: 2,  d: 1,  m: 1,  kind: 'foot', art: 'warriors', bow: 1, up: 'archer' },
    scout:      { name: 'Scout',        tech: null,           cost: 12,  a: 0,  d: 1,  m: 2,  kind: 'explorer', art: 'explorer', sight: 2, up: 'explorer' },
    galley:     { name: 'Galley', coast: 1, tech: 'bronze',   cost: 35,  a: 2,  d: 2,  m: 3,  kind: 'ship', art: 'longboat', cap: 1, up: 'caravel' },
    ram:        { name: 'Battering Ram', tech: 'bronze',      cost: 30,  a: 3,  d: 1,  m: 1,  kind: 'siege', art: 'catapult', ignoreWalls: 1, up: 'catapult' },
    horsearcher:{ name: 'Horse Archers', res: 'horses', tech: 'horse', cost: 30, a: 3, d: 1, m: 2, kind: 'horse', art: 'mounted_archers', mounted: 1, bow: 1, up: 'knight' },
    siegetower: { name: 'Siege Tower',  tech: 'construction', cost: 40,  a: 2,  d: 2,  m: 1,  kind: 'siege', art: 'catapult', ignoreWalls: 1, up: 'trebuchet' },
    longbowman: { name: 'Longbowmen',   tech: 'feudalism',    cost: 40,  a: 6,  d: 2,  m: 1,  kind: 'foot', art: 'arbalests', bow: 1, up: 'musketman' },
    manatarms:  { name: 'Men-at-Arms', res: 'iron', tech: 'chivalry', cost: 45, a: 5, d: 3, m: 1, kind: 'foot', art: 'pikemen', up: 'musketman' },
    medic:      { name: 'Medic',        tech: 'medicine',     cost: 30,  a: 0,  d: 1,  m: 1,  kind: 'foot', art: 'emissary', medic: 2 },
    milengineer:{ name: 'Military Engineers', tech: 'engineering', cost: 40, a: 0, d: 1, m: 1, kind: 'worker', art: 'engineers', fastBuild: 1, up: 'engineers' },
    supplywagon:{ name: 'Supply Wagon', tech: 'wheel',        cost: 25,  a: 0,  d: 1,  m: 1,  kind: 'foot', art: 'caravan', supply: 1 },
    balloon:    { name: 'Observation Balloon', tech: 'physics', cost: 30, a: 0, d: 1, m: 1, kind: 'foot', art: 'explorer', sight: 4 },
    mortar:     { name: 'Mortar',       tech: 'militaryscience', cost: 45, a: 9, d: 2, m: 1,  kind: 'siege', art: 'artillery', gun: 1, up: 'artillery' },
    biplane:    { name: 'Biplane',      base: 'fighter', tech: 'combustion', cost: 45, a: 3, d: 2, m: 7, up: 'fighter' },
    antiair:    { name: 'Anti-Air Gun', tech: 'advancedflight', cost: 45, a: 2, d: 5, m: 1, kind: 'foot', art: 'alpine_troops', gun: 1, antiAir: 2 },
    rocketart:  { name: 'Rocket Artillery', res: 'oil', tech: 'rocketry', cost: 80, a: 16, d: 3, m: 2, kind: 'siege', art: 'howitzer', gun: 1 },
    zeppelin:   { name: 'Zeppelin',     base: 'bomber', res: null, tech: 'flight', cost: 70, a: 6, d: 2, m: 5, fuel: 3, up: 'bomber', art: 'zeppelin', look: 'zeppelin' },
    spyplane:   { name: 'Spy Plane',    base: 'fighter', res: 'oil', tech: 'radar', cost: 60, a: 0, d: 2, m: 16, fuel: 1, sight: 6, a2a: 0, up: 0, art: 'spyplane' },
    hovercraft: { name: 'Hovercraft',   res: 'oil', tech: 'amphibiouswarfare', cost: 75, a: 7, d: 5, m: 4, kind: 'tank', art: 'hovercraft', skim: 1, gun: 1 },
    giantrobot: { name: 'Giant Robot',  res: 'aluminium', tech: 'cybernetics', cost: 320, a: 32, d: 26, m: 3, kind: 'tank', art: 'giantrobot', robot: 1, gun: 1 },
    jetbomber:  { name: 'Jet Bomber',   base: 'bomber', tech: 'rocketry', cost: 130, a: 14, d: 2, m: 10, up: 'stealthbomber' },
    // the Information Age
    hovertank:  { name: 'Hover Tank',   base: 'armor', tech: 'smartmaterials', cost: 110, a: 18, d: 12, m: 4, art: 'heavy_tank' },
    laserart:   { name: 'Laser Artillery', base: 'howitzer', tech: 'directedenergy', cost: 100, a: 22, d: 3, m: 2 },
    droneswarm: { name: 'Drone Swarm',  base: 'drone', tech: 'autonomous', cost: 90, a: 12, d: 4, m: 14 },
    holkan:     { name: 'Holkan', base: 'spearman', civ: 'Maya', replaces: 'spearman', a: 2, d: 2, art: 'militia' },
    quinquereme:{ name: 'Quinquereme', base: 'trireme', civ: 'Carthaginians', replaces: 'trireme', a: 3, d: 2, cost: 35, art: 'trireme' },
    voichien:   { name: 'Voi Chiến', base: 'chariot', civ: 'Vietnamese', replaces: 'chariot', a: 4, d: 3, m: 1, art: 'elephants' },
    waka:       { name: 'Waka', base: 'trireme', civ: 'Polynesians', replaces: 'trireme', coast: 0, m: 4, art: 'longboat' },
    mtepe:      { name: 'Mtepe', base: 'caravel', civ: 'Swahili', replaces: 'caravel', m: 4, cost: 30, cap: 4, art: 'caravel' },
    blackarmy:  { name: 'Black Army Hussar', base: 'knight', civ: 'Hungarians', replaces: 'knight', a: 5, d: 2, m: 3, art: 'uhlan' },
    carolean:   { name: 'Carolean', base: 'musketman', civ: 'Swedes', replaces: 'musketman', a: 4, d: 3, art: 'grenadier' },
    malon:      { name: 'Malón Raider', base: 'horseman', civ: 'Mapuche', replaces: 'horseman', a: 3, d: 1, m: 3, art: 'mounted_archers' },
    hchariot:   { name: 'Heavy Chariot', base: 'chariot', civ: 'Hittites', replaces: 'chariot', a: 4, d: 2, m: 2, cost: 30, art: 'chariot' },
    galleass:   { name: 'Galleass', base: 'caravel', civ: 'Venetians', replaces: 'caravel', a: 4, d: 3, art: 'flagship' },
    pitati:     { name: 'Pítati Archers', base: 'archer', civ: 'Kush', replaces: 'archer', a: 4, d: 2, m: 2, art: 'archers', bow: 1 },
    minasgeraes:{ name: 'Minas Geraes', base: 'battleship', civ: 'Brazilians', replaces: 'battleship', a: 14, d: 12, cost: 150, art: 'battleship' },
    gaesatae:   { name: 'Gaesatae',     civ: 'Celts',      replaces: 'swordsman', tech: 'iron', cost: 35, a: 5, d: 2, m: 1, kind: 'foot', art: 'gladiators', up: 'musketman' },
    paratroopers: { name: 'Paratroopers', tech: 'combinedarms', cost: 60, a: 6, d: 4, m: 1,  kind: 'foot',  art: 'paratroopers', gun: 1 },
    nuke:       { name: 'Nuclear Missile', tech: 'rocketry', res: 'uranium', cost: 160, a: 0, d: 1, m: 0, kind: 'missile', art: 'nuclear', reqWonder: 'manhattan', range: 12, desc: 'Launched once from the city it stands in at any tile within 12: destroys every unit there and around it, halves a city, and leaves fallout. Needs the Manhattan Project to exist somewhere in the world.' },
    howitzer:   { name: 'Howitzer',     tech: 'robotics',     cost: 70,  a: 14, d: 2,  m: 2,  kind: 'siege', art: 'howitzer', gun: 1, ignoreWalls: 1 },

    workboat:   { name: 'Work Boat', coast: 1,    tech: 'mapmaking',    cost: 30,  a: 0,  d: 1,  m: 3,  kind: 'ship', art: 'workboat', boat: 1, desc: 'Builds fishing boats on a sea resource inside your borders, and is used up doing it.' },
    trireme:    { name: 'Trireme', coast: 1,      tech: 'mapmaking',    cost: 30,  a: 1,  d: 1,  m: 3,  kind: 'ship', art: 'trireme', cap: 2, up: 'caravel' },
    caravel:    { name: 'Caravel',      tech: 'navigation',   cost: 40,  a: 2,  d: 1,  m: 3,  kind: 'ship', art: 'caravel', cap: 3, up: 'galleon' },
    galleon:    { name: 'Galleon',      tech: 'magnetism',    cost: 40,  a: 0,  d: 2,  m: 4,  kind: 'ship', art: 'galleon', cap: 4, up: 'transport' },
    frigate:    { name: 'Frigate', res: 'iron',      tech: 'magnetism',    cost: 50,  a: 4,  d: 2,  m: 4,  kind: 'ship', art: 'frigate', cap: 2, up: 'ironclad' },
    ironclad:   { name: 'Ironclad', res: 'coal',     tech: 'steamengine',  cost: 60,  a: 4,  d: 4,  m: 4,  kind: 'ship', art: 'ironclad', cap: 0, up: 'destroyer' },
    destroyer:  { name: 'Destroyer', res: 'oil',    tech: 'electricity',  cost: 60,  a: 4,  d: 4,  m: 8,  kind: 'ship', art: 'destroyer', cap: 0, sight: 2, up: 'cruiser' },
    transport:  { name: 'Transport', res: 'coal',    tech: 'industrialization', cost: 50, a: 0, d: 3, m: 5, kind: 'ship', art: 'transport', cap: 8 },
    cruiser:    { name: 'Cruiser', res: 'oil',      tech: 'steel',        cost: 80,  a: 6,  d: 6,  m: 5,  kind: 'ship', art: 'cruiser', cap: 0, sight: 2, up: 'aegis' },
    battleship: { name: 'Battleship', res: 'oil',   tech: 'automobile',   cost: 160, a: 12, d: 12, m: 4,  kind: 'ship', art: 'battleship', cap: 0, sight: 2 },
    submarine:  { name: 'Submarine', res: 'oil',    tech: 'combustion',   cost: 60,  a: 12, d: 2,  m: 5,  kind: 'ship', art: 'submarine', cap: 0, sight: 2 },
    carrier:    { name: 'Carrier', res: 'oil',      tech: 'advancedflight', cost: 160, a: 1, d: 9, m: 5,  kind: 'ship', art: 'carrier', cap: 0, aircap: 8, sight: 2 },
    aegis:      { name: 'AEGIS Cruiser', res: 'oil', tech: 'rocketry',    cost: 100, a: 8,  d: 8,  m: 5,  kind: 'ship', art: 'aegis_cruiser', cap: 0, sight: 2, antiAir: 5 },

    fighter:    { name: 'Fighter', res: 'oil',      tech: 'flight',       cost: 60,  a: 4,  d: 3,  m: 10, kind: 'air', art: 'fighter', fuel: 1, a2a: 1, up: 'stealthfighter' },
    bomber:     { name: 'Bomber', res: 'oil',       tech: 'advancedflight', cost: 120, a: 12, d: 1, m: 8, kind: 'air', art: 'bomber', fuel: 2, up: 'stealthbomber' },
    helicopter: { name: 'Helicopter', res: 'oil',   tech: 'combinedarms', cost: 100, a: 10, d: 3,  m: 6,  kind: 'air', art: 'helicopter', fuel: 0 },
    stealthfighter: { name: 'Stealth Fighter', res: 'aluminium', tech: 'stealth', cost: 80, a: 8, d: 4, m: 14, kind: 'air', art: 'stealth_fighter', fuel: 1, a2a: 1 },
    stealthbomber:  { name: 'Stealth Bomber', res: 'aluminium',  tech: 'stealth', cost: 160, a: 14, d: 5, m: 12, kind: 'air', art: 'stealth_bomber', fuel: 2 },

    /* unique units */
    legion:     { name: 'Legion', res: 'iron',          civ: 'Romans',      replaces: 'swordsman', tech: 'iron',       cost: 40, a: 4, d: 3, m: 1, kind: 'foot',  art: 'legion', up: 'musketman' },
    warchariot: { name: 'War Chariot', res: 'horses',     civ: 'Egyptians',   replaces: 'chariot',   tech: 'wheel',      cost: 30, a: 4, d: 2, m: 2, kind: 'horse', art: 'chariot', up: 'knight', mounted: 1 },
    chukonu:    { name: 'Chu-Ko-Nu',       civ: 'Chinese',     replaces: 'pikeman',   tech: 'feudalism',  cost: 30, a: 3, d: 3, m: 1, kind: 'foot',  art: 'arbalests', up: 'musketman', anti: 1 },
    immortal:   { name: 'Immortals', res: 'iron',       civ: 'Persians',    replaces: 'swordsman', tech: 'iron',       cost: 40, a: 4, d: 3, m: 1, kind: 'foot',  art: 'archers', up: 'musketman' },
    mandekalu:  { name: 'Mandekalu Cavalry', res: 'horses', civ: 'Malians',   replaces: 'knight',    tech: 'chivalry',   cost: 40, a: 5, d: 3, m: 2, kind: 'horse', art: 'crusaders', up: 'dragoon', mounted: 1 },
    shipline:   { name: 'Ship of the Line', res: 'iron', civ: 'English',    replaces: 'frigate',   tech: 'magnetism',  cost: 50, a: 6, d: 3, m: 5, kind: 'ship',  art: 'flagship', cap: 2, up: 'ironclad' },
    samurai:    { name: 'Samurai',         civ: 'Japanese',    replaces: 'pikeman',   tech: 'feudalism',  cost: 30, a: 3, d: 3, m: 1, kind: 'foot',  art: 'samurai', up: 'musketman', anti: 1 },
    jaguar:     { name: 'Jaguar Warriors', civ: 'Aztecs',      replaces: 'warrior',   tech: null,         cost: 10, a: 2, d: 1, m: 1, kind: 'foot',  art: 'warriors', up: 'pikeman' },
    hoplite:    { name: 'Hoplites',        civ: 'Greeks',      replaces: 'spearman',  tech: 'bronze',     cost: 20, a: 1, d: 3, m: 1, kind: 'foot',  art: 'phalanx', up: 'pikeman' },
    keshik:     { name: 'Keshik', res: 'horses',          civ: 'Mongols',     replaces: 'knight',    tech: 'chivalry',   cost: 40, a: 5, d: 2, m: 3, kind: 'horse', art: 'mounted_archers', up: 'dragoon', mounted: 1 },
    longship:   { name: 'Longship', coast: 1,        civ: 'Vikings',     replaces: 'trireme',   tech: 'mapmaking',  cost: 30, a: 2, d: 1, m: 4, kind: 'ship',  art: 'longboat', cap: 3, up: 'caravel' },
    impi:       { name: 'Impi',            civ: 'Zulus',       replaces: 'pikeman',   tech: 'feudalism',  cost: 25, a: 2, d: 2, m: 2, kind: 'foot',  art: 'militia', up: 'musketman', anti: 1 },
    janissary:  { name: 'Janissaries',     civ: 'Ottomans',    replaces: 'musketman', tech: 'gunpowder',  cost: 30, a: 4, d: 4, m: 1, kind: 'foot',  art: 'grenadier', up: 'rifleman', gun: 1 },
    cossack:    { name: 'Cossacks', res: 'horses',        civ: 'Russians',    replaces: 'cavalry',   tech: 'tactics',    cost: 60, a: 8, d: 4, m: 3, kind: 'horse', art: 'uhlan', up: 'tank', mounted: 1, gun: 1 },
    slinger:    { name: 'Slingers',        civ: 'Incas',       replaces: 'archer',    tech: 'archery', cost: 25, a: 3, d: 2, m: 1, kind: 'foot', art: 'archers', up: 'musketman', allTerrain: 1 },
    camelarcher:{ name: 'Camel Archers',   civ: 'Arabs',       replaces: 'knight',    tech: 'chivalry',   cost: 40, a: 5, d: 2, m: 2, kind: 'horse', art: 'dromedari', up: 'dragoon', mounted: 1 },
    guard:      { name: 'Imperial Guard',  civ: 'French',      replaces: 'rifleman',  tech: 'rifling', cost: 40, a: 6, d: 5, m: 1, kind: 'foot', art: 'line_infantry', up: 'infantry', gun: 1 },
    panzer:     { name: 'Panzers', res: 'oil',         civ: 'Germans',     replaces: 'tank',      tech: 'automobile', cost: 70, a: 11, d: 5, m: 3, kind: 'tank', art: 'heavy_tank', up: 'armor', gun: 1 },
    conquistador: { name: 'Conquistadors', res: 'horses', civ: 'Spanish',     replaces: 'knight',    tech: 'chivalry',   cost: 40, a: 5, d: 2, m: 2, kind: 'horse', art: 'dragoons', up: 'dragoon', mounted: 1, allTerrain: 1 },
    elephant:   { name: 'War Elephants',   civ: 'Indians',     replaces: 'horseman',  tech: 'horse',      cost: 30, a: 4, d: 2, m: 1, kind: 'horse', art: 'elephants', up: 'knight' },
    turtleship: { name: 'Turtle Ship', res: 'iron',     civ: 'Koreans',     replaces: 'frigate',   tech: 'magnetism',  cost: 50, a: 5, d: 5, m: 4, kind: 'ship',  art: 'junk', cap: 2, up: 'ironclad' },
    bowman:     { name: 'Bowmen',          civ: 'Babylonians', replaces: 'archer',    tech: 'archery', cost: 30, a: 3, d: 3, m: 1, kind: 'foot', art: 'archers', up: 'crossbowman' },
    minuteman:  { name: 'Minutemen',       civ: 'Americans',   replaces: 'musketman', tech: 'gunpowder',  cost: 30, a: 3, d: 4, m: 1, kind: 'foot',  art: 'musket_militia', up: 'rifleman', gun: 1, allTerrain: 1 },
    mehalsefari:{ name: 'Mehal Sefari',    civ: 'Ethiopians',  replaces: 'rifleman',  tech: 'rifling', cost: 40, a: 5, d: 5, m: 1, kind: 'foot', art: 'marksman', up: 'infantry', gun: 1 }
  },

  /* Buildings. Effects: sm/gm/lm/pm = +% science/gold/luxury/production, calm = unhappy made content,
     food = flat food, foodPct, cap = max city size, def/defSea/defAir = defence multiplier vs land/sea/air attacks,
     vet = new units of that kind start veteran, oceanFood/oceanProd per ocean tile, up = gold upkeep.
     civ + replaces = a nation's unique building (it also counts as the building it replaces). */
  BUILDINGS: {
    barracks:    { name: 'Barracks',       tech: null,             cost: 30,  up: 1, vet: 'land', desc: 'New land units start as veterans (+50% strength).' },
    granary:     { name: 'Granary',        tech: 'pottery',        cost: 40,  up: 1, granary: 1, desc: 'Keeps half the food store when the city grows.' },
    walls:       { name: 'City Walls',     tech: 'masonry',        cost: 40,  up: 0, def: 2, desc: 'Doubles defence against land attacks.' },
    castle:      { name: 'Castle',         tech: 'feudalism',      cost: 80,  up: 1, def: 2.5, req: 'walls', desc: 'Defence against land attacks x2.5 (City Walls give x2); the city fires harder at enemies next to it. Needs City Walls.' },
    starfort:    { name: 'Star Fort',      tech: 'metallurgy',     cost: 120, up: 2, def: 3, req: 'castle', siegeProof: 1, desc: 'Defence against land attacks x3, and siege weapons no longer get past it; the city fires at enemies up to 2 tiles away. Needs a Castle.' },
    defencegrid: { name: 'Defence Grid',   tech: 'rocketry',       cost: 200, up: 3, def: 3.5, req: 'starfort', siegeProof: 1, defAir: 1.5, desc: 'Defence against land attacks x3.5 and air attacks x1.5; the city fires hard at enemies up to 2 tiles away. Needs a Star Fort.' },
    temple:      { name: 'Temple', cult: 1, faith: 1,         tech: 'ceremonial',     cost: 30,  up: 1, calm: 2, desc: 'Makes 2 unhappy citizens content.' },
    library:     { name: 'Library', cult: 1,        tech: 'writing',        cost: 60,  up: 1, sm: 0.5, desc: '+50% science.' },
    market:      { name: 'Marketplace',    tech: 'currency',       cost: 60,  up: 0, gm: 0.5, lm: 0.5, desc: '+50% gold and luxuries.' },
    courthouse:  { name: 'Courthouse', cult: 1,     tech: 'codeoflaws',     cost: 50,  up: 1, calm: 1, desc: 'Makes 1 unhappy citizen content.' },
    harbour:     { name: 'Harbour',        tech: 'seafaring',      cost: 60,  up: 1, coastal: 1, oceanFood: 1, desc: '+1 food on ocean tiles. Coastal cities only.' },
    museum:      { name: 'Museum', cult: 2,         tech: 'archaeology',    cost: 110, up: 2, desc: 'Holds 2 artifacts dug up by Archaeologists.' },
    amphitheatre:{ name: 'Amphitheatre', cult: 2,   tech: 'construction',   cost: 70,  up: 3, calm: 3, desc: 'Makes 3 unhappy citizens content.' },
    aqueduct:    { name: 'Aqueduct',       tech: 'construction',   cost: 60,  up: 1, cap: 16, desc: 'Lets the city grow past size 8.' },
    cathedral:   { name: 'Cathedral', cult: 3, faith: 2,      tech: 'monotheism',     cost: 100, up: 2, calm: 3, desc: 'Makes 3 unhappy citizens content.' },
    university:  { name: 'University', cult: 2,     tech: 'university',     cost: 120, up: 2, sm: 0.5, req: 'library', desc: '+50% science.' },
    bank:        { name: 'Bank',           tech: 'banking',        cost: 90,  up: 1, gm: 0.3, lm: 0.3, req: 'market', desc: '+30% gold and luxuries.' },
    coastalfort: { name: 'Coastal Fortress', tech: 'metallurgy',   cost: 60,  up: 1, coastal: 1, defSea: 2, desc: 'Doubles defence against ships. Coastal cities only.' },
    broadcast:   { name: 'Broadcast Tower', cult: 3, tech: 'radio', cost: 120, up: 2, desc: '+3 culture, and the city\u2019s tourism counts 50% more.' },
    carboncap:   { name: 'Carbon Capture', tech: 'recycling', cost: 180, up: 3, req: 'factory', desc: 'Draws carbon out of the air every turn. Enough of them can slowly bring the climate back a stage.' },
    floodbarrier: { name: 'Flood Barrier', tech: 'sanitation', cost: 120, up: 2, desc: 'Protects the city and its land from rising seas.' },
    sewer:       { name: 'Sewer System',   tech: 'sanitation',     cost: 100, up: 2, cap: 99, req: 'aqueduct', desc: 'Lets the city grow past size 16.' },
    stockexchange:{ name: 'Stock Exchange', cult: 1, tech: 'thecorporation', cost: 120, up: 2, gm: 0.4, req: 'bank', desc: '+40% gold.' },
    factory:     { name: 'Factory',        tech: 'industrialization', cost: 140, up: 3, pm: 0.5, pollutes: 1, desc: '+50% production (adds pollution).' },
    powerplant:  { name: 'Power Plant',    tech: 'refining',       cost: 120, up: 2, pm: 0.25, req: 'factory', pollutes: 1, desc: '+25% production (adds pollution).' },
    supermarket: { name: 'Supermarket',    tech: 'refrigeration',  cost: 80,  up: 2, foodPct: 0.25, desc: '+25% food.' },
    researchlab: { name: 'Research Lab', cult: 1,   tech: 'computers',      cost: 140, up: 2, sm: 0.5, req: 'university', desc: '+50% science.' },
    masstransit: { name: 'Mass Transit',   tech: 'massproduction', cost: 120, up: 2, cleanPop: 1, desc: 'Citizens no longer cause pollution.' },
    recycling:   { name: 'Recycling Center', tech: 'recycling',    cost: 140, up: 2, cleanProd: 0.66, desc: 'Cuts pollution from production by two thirds.' },
    sam:         { name: 'SAM Battery',    tech: 'rocketry',       cost: 70,  up: 2, defAir: 2, desc: 'Doubles defence against aircraft.' },
    airport:     { name: 'Airport',        tech: 'radio',          cost: 120, up: 3, vet: 'air', desc: 'New aircraft start as veterans. Aircraft refuel here.' },
    offshore:    { name: 'Offshore Platform', tech: 'miniaturization', cost: 120, up: 3, coastal: 1, oceanProd: 1, desc: '+1 shield on ocean tiles.' },
    nuclearplant:{ name: 'Nuclear Plant',  tech: 'nuclearpower',   cost: 160, up: 2, pm: 0.25, req: 'factory', res: 'uranium', desc: '+25% production without pollution. Needs Uranium.' },
    mfgplant:    { name: 'Manufacturing Plant', tech: 'robotics',  cost: 220, up: 4, pm: 0.25, req: 'factory', desc: '+25% production.' },

    /* founded by Great People (cannot be built) */
    gpacademy:   { name: 'Academy',          tech: 'nobuild', cost: 0, cult: 3, sm: 0.5, gpOnly: 1, desc: 'Founded by a Great Scientist: +50% science.' },
    gpschool:    { name: 'Military Academy', tech: 'nobuild', cost: 0, cult: 1, vet: 'all', gpOnly: 1, desc: 'Founded by a Great General: every unit built here starts as a veteran.' },
    /* spaceship parts: build again and again; they go to your spaceship, not the city */
    space_s:     { name: 'Space Structural', tech: 'spaceflight',  cost: 80,  space: 's', res: 'aluminium', desc: 'Spaceship frame. Needs Aluminium and the Apollo Program built somewhere in the world.' },
    space_c:     { name: 'Space Component',  tech: 'plastics',     cost: 160, space: 'c', desc: 'Engines and fuel: each pair makes the flight faster.' },
    space_m:     { name: 'Space Module',     tech: 'superconductor', cost: 320, space: 'm', desc: 'Habitat, life support and solar power.' },

    /* wonders (one in the world each) */
    pyramids:    { name: 'Pyramids', cult: 3,               tech: 'bronze',        cost: 180, wonder: 1, pm: 0.25, desc: '+25% production in this city.' },
    colossus:    { name: 'Colossus', cult: 2,               tech: 'bronze',        cost: 180, wonder: 1, oceanTrade: 1, desc: '+1 trade on ocean tiles worked by this city.' },
    gardens:     { name: 'Hanging Gardens', cult: 3,        tech: 'pottery',       cost: 180, wonder: 1, desc: '+1 content citizen in every city you own.' },
    lighthouse:  { name: 'Lighthouse', cult: 2,             tech: 'mapmaking',     cost: 180, wonder: 1, desc: 'Your ships get +1 move and start as veterans.' },
    greatwall:   { name: 'Great Wall', cult: 2,             tech: 'construction',  cost: 220, wonder: 1, desc: 'Counts as City Walls in all your cities, and barbarians cannot enter your land, until you learn Metallurgy. The wall is drawn along your border.' },
    greatlib:    { name: 'Great Library', cult: 4,          tech: 'literacy',      cost: 220, wonder: 1, desc: 'You learn any technology already known to two nations you have met.' },
    artemis:     { name: 'Temple of Artemis', cult: 5, faith: 3,      tech: 'mysticism',     cost: 200, wonder: 1, desc: 'Temples calm 2 more citizens in all your cities.' },
    marcopolo:   { name: "Marco Polo's Embassy", cult: 3,   tech: 'trade',         cost: 200, wonder: 1, desc: 'You make contact with every nation in the world.' },
    observatory: { name: "Copernicus' Observatory", cult: 3, tech: 'astronomy',    cost: 260, wonder: 1, sm: 1, desc: '+100% science in this city.' },
    suntzu:      { name: "Sun Tzu's War Academy", cult: 2,  tech: 'feudalism',     cost: 260, wonder: 1, desc: 'New land units in all your cities start as veterans.' },
    kingrichard: { name: "King Richard's Crusade", cult: 2, tech: 'engineering',   cost: 260, wonder: 1, pm: 0.5, desc: '+50% production in this city.' },
    michelangelo:{ name: "Michelangelo's Chapel", cult: 6, faith: 3,  tech: 'monotheism',    cost: 300, wonder: 1, desc: 'Counts as a Cathedral in every city you own.' },
    magellan:    { name: "Magellan's Expedition", cult: 2,  tech: 'navigation',    cost: 300, wonder: 1, desc: 'Your ships get +2 moves.' },
    leonardo:    { name: "Leonardo's Workshop", cult: 3,    tech: 'invention',     cost: 350, wonder: 1, desc: 'Each turn one of your obsolete units is upgraded for free.' },
    shakespeare: { name: "Shakespeare's Theatre", cult: 6,  tech: 'sanitation',    cost: 300, wonder: 1, desc: 'No unhappy citizens in this city.' },
    bach:        { name: "J.S. Bach's Cathedral", cult: 6, faith: 3,  tech: 'theology',      cost: 380, wonder: 1, desc: 'Two unhappy citizens become content in every city you own.' },
    newton:      { name: "Isaac Newton's College", cult: 4, tech: 'theoryofgravity', cost: 380, wonder: 1, sm: 1, desc: '+100% science in this city.' },
    smith:       { name: "A. Smith's Trading Co.", cult: 3, tech: 'economics',     cost: 400, wonder: 1, desc: 'Pays the upkeep of every building that costs 1 gold.' },
    darwin:      { name: "Darwin's Voyage", cult: 3,        tech: 'railroad',      cost: 400, wonder: 1, desc: 'Two free technologies at once.' },
    liberty:     { name: 'Statue of Liberty', cult: 4,      tech: 'democracy',     cost: 400, wonder: 1, desc: 'Change government without anarchy.' },
    eiffel:      { name: 'Eiffel Tower', cult: 5,           tech: 'industrialization', cost: 400, wonder: 1, desc: '+2 trade in every city you own.' },
    suffrage:    { name: "Women's Suffrage", cult: 3,       tech: 'industrialization', cost: 480, wonder: 1, desc: 'Halves war weariness in all your cities.' },
    hoover:      { name: 'Hoover Dam', cult: 3,             tech: 'electronics',   cost: 550, wonder: 1, desc: '+25% production in every city you own, with no extra pollution.' },
    spysat:      { name: 'Spy Satellites', national: 1, orbit: 1, tech: 'spaceflight', cost: 300, up: 3, fx: { satSight: 1 }, desc: 'You see every tile of the world, and every unit on it, as it is now. One per nation; needs the Apollo Program built somewhere in the world.' },
    weathersat:  { name: 'Weather Satellites', national: 1, orbit: 1, tech: 'spaceflight', cost: 220, up: 2, fx: { weatherProof: 1 }, desc: 'Storms at sea and blizzards never catch your units out, and your cities lose no food to drought. One per nation; needs the Apollo Program.' },
    moonland:    { name: 'Moon Landing', national: 1, orbit: 1, moon: 1, cult: 4, tech: 'spaceflight', cost: 400, desc: 'People walk on the Moon. The first nation to land begins a golden age and its city gains 300 culture; later landings gain 100. One per nation; needs the Apollo Program.' },
    commsat:     { name: 'Communication Satellites', national: 1, orbit: 1, tech: 'globalization', cost: 260, up: 2, fx: { content: 1, cityCul: 1 }, desc: '+1 content citizen and +1 culture in every city. One per nation; needs the Apollo Program.' },
    telescope:   { name: 'Orbital Telescope', national: 1, orbit: 1, cult: 2, tech: 'plastics', cost: 350, up: 3, sm: 0.5, fx: { sciMul: 0.1 }, desc: '+50% science here and +10% science in every city. One per nation; needs the Apollo Program.' },
    station:     { name: 'Space Station', national: 1, orbit: 1, tech: 'superconductor', cost: 450, up: 4, sm: 0.25, fx: { spaceProd: 0.25 }, desc: 'Spaceship parts are built 25% faster in every city; +25% science here. One per nation; needs the Apollo Program.' },
    apollo:      { name: 'Apollo Program', cult: 3,         tech: 'spaceflight',   cost: 600, wonder: 1, desc: 'Reveals the whole map to you and lets every nation build spaceship parts.' },
    manhattan:   { name: 'The Manhattan Project', cult: 2, tech: 'nuclearfission', cost: 600, wonder: 1, desc: 'Every nation that knows Rocketry and has Uranium can build Nuclear Missiles once this exists.' },
    internet:    { name: 'The Internet', cult: 4,           tech: 'computers',     cost: 600, wonder: 1, desc: '+25% science in every city you own.' },
    un:          { name: 'United Nations',         tech: 'electronics',   cost: 600, wonder: 1, cult: 4, desc: 'Every ' + 10 + ' turns the world votes for a World Leader: you or the most populous rival. A candidate backed by two thirds of the world\u2019s people wins a diplomatic victory.' },
    // buildings added with the wider tree
    forge:       { name: 'Forge',          tech: 'iron',          cost: 60,  up: 1, pm: 0.15, desc: '+15% production.' },
    workshop:    { name: 'Workshop',       tech: 'guilds',        cost: 80,  up: 1, pm: 0.15, desc: '+15% production.' },
    printinghouse: { name: 'Printing House', cult: 1, tech: 'printingpress', cost: 90, up: 1, sm: 0.25, req: 'library', desc: '+25% science. Needs a Library.' },
    operahouse:  { name: 'Opera House', cult: 3, tech: 'acoustics',    cost: 100, up: 2, calm: 1, req: 'amphitheatre', desc: '+3 culture and 1 content citizen. Needs an Amphitheatre.' },
    railstation: { name: 'Railway Station',  tech: 'railroad',      cost: 110, up: 2, pm: 0.15, gm: 0.1, desc: '+15% production and +10% gold.' },
    zoo:         { name: 'Zoo', cult: 1,       tech: 'naturalhistory', cost: 100, up: 2, calm: 2, desc: '2 content citizens and +1 culture.' },
    stadium:     { name: 'Stadium',            tech: 'massmedia',     cost: 140, up: 3, calm: 3, desc: '3 content citizens.' },
    datacentre:  { name: 'Data Centre', cult: 1, tech: 'globalization', cost: 180, up: 3, sm: 0.25, gm: 0.15, req: 'researchlab', desc: '+25% science and +15% gold. Needs a Research Lab.' },
    // national wonders: one per nation, in a city that has natNeed, once the nation has natCities cities
    natcollege:  { name: 'National College', national: 1, cult: 2, tech: 'philosophy', cost: 160, up: 2, sm: 0.5, natNeed: 'library', natCities: 3, desc: '+50% science here. One per nation; needs a Library here and 3 cities.' },
    heroicepic:  { name: 'Heroic Epic', national: 1, cult: 2, tech: 'drama', cost: 140, up: 1, vet: 'land', natCities: 2, desc: 'New land units built here start as veterans; +2 culture. One per nation; needs 2 cities.' },
    grandtemple: { name: 'Grand Temple', national: 1, cult: 3, faith: 5, tech: 'theology', cost: 180, up: 2, calm: 2, natNeed: 'temple', natCities: 4, desc: '+5 faith and 2 content citizens here. One per nation; needs a Temple here and 4 cities.' },
    ironworks:   { name: 'Ironworks', national: 1, tech: 'guilds', cost: 200, up: 2, pm: 0.5, natNeed: 'forge', natCities: 3, desc: '+50% production here. One per nation; needs a Forge here and 3 cities.' },
    treasury:    { name: 'National Treasury', national: 1, cult: 1, tech: 'banking', cost: 200, up: 2, gm: 0.5, natNeed: 'market', natCities: 4, desc: '+50% gold here. One per nation; needs a Marketplace here and 4 cities.' },
    // unique buildings of the nations added later
    beurs:       { name: 'Beurs',          civ: 'Dutch',      replaces: 'bank',     tech: 'banking',    cost: 90,  up: 1, gm: 0.4, lm: 0.3, req: 'market', desc: '+40% gold and +30% luxuries.' },
    feitoria:    { name: 'Feitoria',       civ: 'Portuguese', replaces: 'harbour',  tech: 'seafaring',  cost: 60,  up: 1, coastal: 1, oceanFood: 1, gm: 0.15, desc: '+1 food on ocean tiles and +15% gold. Coastal cities only.' },
    clothhall:   { name: 'Cloth Hall', cult: 2, civ: 'Polish',     replaces: 'market',   tech: 'currency',   cost: 60,  up: 0, gm: 0.5, lm: 0.5, desc: '+50% gold and luxuries, and +2 culture.' },
    hippodrome:  { name: 'Hippodrome', cult: 2, civ: 'Byzantines', replaces: 'amphitheatre', tech: 'construction', cost: 70, up: 2, calm: 4, desc: 'Makes 4 unhappy citizens content; +2 culture.' },
    prasat:      { name: 'Prasat', cult: 2, faith: 2, civ: 'Khmer', replaces: 'temple', tech: 'ceremonial', cost: 35, up: 1, calm: 2, desc: 'Makes 2 unhappy citizens content, +2 faith.' },
    solarfarm:   { name: 'Solar Farm',  tech: 'renewables', cost: 160, up: 1, pm: 0.15, clean: 1, desc: '+15% production, and the city makes less pollution.' },
    quantumlab:  { name: 'Quantum Lab', cult: 1, tech: 'quantum', cost: 220, up: 3, sm: 0.5, req: 'researchlab', desc: '+50% science. Needs a Research Lab.' },
    seedvault:   { name: 'Seed Vault',  tech: 'genomics', cost: 150, up: 1, foodPct: 0.15, granary: 1, desc: '+15% food, and keeps half the food store when the city grows.' },
    pdefence:    { name: 'Planetary Defence', tech: 'rocketry', cost: 120, up: 0, scenProj: 'asteroid', desc: 'Adds 120 shields to the world\u2019s defence against the asteroid. Can be built again and again.' },
    superai:     { name: 'Superintelligence', tech: 'computers', cost: 900, up: 0, scenProj: 'machine', desc: 'The first true artificial mind: +60% science in every city you own, but it must be kept aligned (30 gold a turn), and the risk that it breaks free grows every turn. Only one in the world.' },
    terraformer: { name: 'Terraformer',   tech: 'rocketry', cost: 100, up: 1, scen: 'mars', desc: 'Every 5 turns turns a barren tile near the city into green land.' },
    newpalace:   { name: 'New Palace',    tech: 'masonry',      cost: 150, up: 0, movePalace: 1, desc: 'Moves your capital here: the palace (and all it brings) leaves the old capital. Costs more the more cities you have.' },
    capsule:     { name: 'Time Capsule',  tech: 'printing',     cost: 60,  up: 0, capsule: 1, desc: 'Bury a time capsule, to be opened in 100 turns: culture, and a look back at the world as it is now. One per city.' },
    moonbase:    { name: 'Moon Base',     national: 1, tech: 'spaceflight', cost: 600, up: 4, needMoon: 1, fx: { sciMul: 0.15, spaceProd: 0.2 }, desc: '+15% science and +20% space production. Needs your own Moon Landing. The first nation with a base on the Moon gains culture.' },
    obelisk:     { name: 'Obelisk',       tech: 'masonry',      cost: 40,  up: 0, obelisk: 1, desc: 'Culture that grows as the obelisk ages: +1, and +1 more every 20 turns, up to +6.' },
    botanic:     { name: 'Botanic Garden', tech: 'chemistry',   cost: 110, up: 2, botanic: 1, desc: '+1 food and +1 science for every different kind of resource the city works.' },
    hospital:    { name: 'Hospital',      tech: 'vaccines',     cost: 110, up: 2, calm: 1, foodPct: 0.1, hospital: 1, desc: 'Units here heal fully each turn; +10% food and 1 content citizen.' },
    police:      { name: 'Police Station', tech: 'electricity', cost: 90,  up: 2, calm: 1, police: 1, desc: '1 content citizen (2 under Communism or Fascism), and foreign spy missions here succeed less often.' },
    windmill:    { name: 'Windmill',      tech: 'invention',    cost: 70,  up: 1, farmP: 1, desc: '+1 shield on every farm the city works.' },
    watermill:   { name: 'Watermill',     tech: 'engineering',  cost: 60,  up: 1, riverP: 2, river: 1, desc: '+2 shields. Cities on a river only.' },
    caravanserai:{ name: 'Caravanserai',  tech: 'trade',        cost: 60,  up: 1, routeT: 2, desc: '+2 trade on every trade route from this city.' },
    subway:      { name: 'Subway',        tech: 'massproduction', cost: 140, up: 2, calm: 1, cleanProd: 0.25, req: 'masstransit', desc: '1 content citizen, and production makes 25% less pollution. Needs Mass Transit.' },
    arcology:    { name: 'Arcology',    cult: 2, tech: 'smartmaterials', cost: 260, up: 3, calm: 3, desc: 'A city in one tower: 3 content citizens and +2 culture.' },
    egroup:      { name: 'E-Group', base: 'library', civ: 'Maya', replaces: 'library', faith: 1, cult: 2, desc: '+50% science, +1 faith and +2 culture: a plaza for watching the sun.' },
    cothon:      { name: 'Cothon', base: 'harbour', civ: 'Carthaginians', replaces: 'harbour', gm: 0.2, desc: '+1 food on ocean tiles and +20% gold. Coastal cities only.' },
    thanh:       { name: 'Thành', base: 'walls', civ: 'Vietnamese', replaces: 'walls', calm: 1, desc: 'Doubles defence against land attacks; makes 1 unhappy citizen content.' },
    marae:       { name: 'Marae', base: 'temple', civ: 'Polynesians', replaces: 'temple', faith: 2, cult: 2, desc: 'Makes 2 unhappy citizens content; +2 faith and +2 culture.' },
    coralhouse:  { name: 'Coral Stone House', base: 'market', civ: 'Swahili', replaces: 'market', gm: 0.6, cult: 1, desc: '+60% gold, +50% luxuries and +1 culture.' },
    thermalbath: { name: 'Thermal Bath', base: 'aqueduct', civ: 'Hungarians', replaces: 'aqueduct', calm: 1, cult: 1, desc: 'Lets the city grow past size 8; makes 1 unhappy citizen content; +1 culture.' },
    royalacademy:{ name: 'Royal Academy of Sciences', base: 'university', civ: 'Swedes', replaces: 'university', sm: 0.6, cult: 3, desc: '+60% science and +3 culture.' },
    chemamull:   { name: 'Chemamüll', base: 'courthouse', civ: 'Mapuche', replaces: 'courthouse', calm: 2, cult: 2, desc: 'Makes 2 unhappy citizens content; +2 culture.' },
    liongate:    { name: 'Lion Gate', base: 'walls', civ: 'Hittites', replaces: 'walls', cult: 1, pm: 0.05, desc: 'Doubles defence against land attacks; +5% production and +1 culture.' },
    arsenale:    { name: 'Arsenale', base: 'harbour', civ: 'Venetians', replaces: 'harbour', pm: 0.25, desc: '+1 food on ocean tiles and +25% production. Coastal cities only.' },
    nubianpyramid:{ name: 'Nubian Pyramid', base: 'temple', civ: 'Kush', replaces: 'temple', faith: 2, cult: 2, pm: 0.05, desc: 'Makes 2 unhappy citizens content; +2 faith, +2 culture and +5% production.' },
    sambaschool: { name: 'Samba School', base: 'amphitheatre', civ: 'Brazilians', replaces: 'amphitheatre', cult: 4, calm: 4, desc: 'Makes 4 unhappy citizens content; +4 culture.' },
    oppidum:     { name: 'Oppidum', cult: 1,  civ: 'Celts',      replaces: 'walls',    tech: 'masonry',    cost: 35,  up: 0, def: 2, desc: 'Doubles defence against land attacks; +1 culture.' },
    // wonders added with the wider tree. Local effects use the building fields (sm, gm, pm, calm, faith, cult);
    // fx is a lasting bonus for the owner's whole nation, and stops at `obs` (a technology the owner learns)
    stonehenge:  { name: 'Stonehenge', cult: 3, faith: 3, tech: 'calendar', cost: 160, wonder: 1, fx: { templeFaith: 1 }, desc: '+3 faith here; every Temple you own gives +1 faith.' },
    mausoleum:   { name: 'Mausoleum of Halicarnassus', cult: 3, calm: 1, tech: 'masonry', cost: 180, wonder: 1, fx: { cheapWalls: 1 }, desc: 'City Walls cost half as much in all your cities; 1 content citizen here.' },
    zeus:        { name: 'Statue of Zeus', cult: 2, tech: 'bronze', cost: 180, wonder: 1, fx: { attackMul: 0.05, healPlus: 1 }, obs: 'gunpowder', desc: 'Your land units attack 5% harder and heal 1 more a turn, until you learn Gunpowder.' },
    oracle:      { name: 'The Oracle', cult: 3, faith: 2, tech: 'philosophy', cost: 220, wonder: 1, fx: { gpMul: 0.25 }, desc: 'Great people come 25% faster in all your cities; +2 faith here.' },
    colosseum:   { name: 'Colosseum', cult: 3, calm: 4, tech: 'drama', cost: 240, wonder: 1, fx: { luxMul: 0.25 }, desc: '4 content citizens here; luxuries make 25% more happiness in every city.' },
    terracotta:  { name: 'Terracotta Army', cult: 2, tech: 'monarchy', cost: 240, wonder: 1, fx: { unitFree: 1, landVet: 1 }, obs: 'conscription', desc: 'Every city supports 1 more unit free; new land units start as veterans (until Conscription).' },
    petra:       { name: 'Petra', cult: 3, gm: 0.25, tech: 'currency', cost: 220, wonder: 1, fx: { routeBonus: 1 }, desc: '+25% gold here; your trade routes give +1 trade each.' },
    angkor:      { name: 'Angkor Wat', cult: 4, faith: 2, tech: 'civilservice', cost: 300, wonder: 1, fx: { cityF: 1 }, desc: '+1 food in every city you own; +2 faith here.' },
    forbidden:   { name: 'Forbidden Palace', cult: 3, tech: 'civilservice', cost: 320, wonder: 1, fx: { empireFree: 4, content: 1 }, desc: 'Four more cities before size brings unhappiness, and 1 more content citizen in every city.' },
    notredame:   { name: 'Notre Dame', cult: 5, faith: 3, tech: 'architecture', cost: 320, wonder: 1, fx: { templeContent: 1 }, desc: 'Temples calm 1 more citizen in all your cities; +3 faith here.' },
    bazaar:      { name: 'Grand Bazaar', cult: 3, gm: 0.5, tech: 'guilds', cost: 320, wonder: 1, fx: { goldMul: 0.1 }, desc: '+50% gold here and +10% gold in every city you own.' },
    hagiasophia: { name: 'Hagia Sophia', cult: 5, faith: 5, tech: 'acoustics', cost: 360, wonder: 1, fx: { cityFaith: 1 }, desc: '+1 faith in every city you own; +5 faith here.' },
    porcelain:   { name: 'Porcelain Tower', cult: 3, sm: 0.25, tech: 'printingpress', cost: 380, wonder: 1, fx: { sciMul: 0.1 }, desc: '+10% science in every city you own and +25% here.' },
    uffizi:      { name: 'Uffizi Gallery', cult: 8, tech: 'humanism', cost: 400, wonder: 1, fx: { cityCul: 1 }, desc: '+1 culture in every city you own; +8 culture here.' },
    versailles:  { name: 'Palace of Versailles', cult: 6, calm: 2, tech: 'absolutism', cost: 420, wonder: 1, fx: { buyDisc: 0.15, content: 1 }, desc: 'Buying costs 15% less and 1 more citizen is content in every city.' },
    brandenburg: { name: 'Brandenburg Gate', cult: 3, tech: 'militaryscience', cost: 480, wonder: 1, fx: { landVet: 1, attackMul: 0.05 }, desc: 'New land units start as veterans and attack 5% harder.' },
    louvre:      { name: 'The Louvre', cult: 10, tech: 'naturalhistory', cost: 520, wonder: 1, fx: { heritage: 1 }, desc: '+10 culture here; every wonder you own also counts its culture again in its city.' },
    panama:      { name: 'Panama Canal', cult: 3, tech: 'explosives', cost: 500, wonder: 1, coastal: 1, fx: { shipMoves: 1, coastT: 2 }, desc: 'Digs a channel from this city to the nearest other sea that ships can sail through; your ships get +1 move and coastal cities +2 trade. Must be built on the coast.' },
    machupicchu: { name: 'Machu Picchu', cult: 4, gm: 0.25, tech: 'architecture', cost: 300, wonder: 1, mountain: 1, desc: 'Built on a mountain beside the city: mountains this city works give +1 food and +2 gold, and +25% gold here. The city must be next to a mountain.' },
    broadway:    { name: 'Broadway', cult: 10, calm: 3, tech: 'massmedia', cost: 580, wonder: 1, fx: { luxMul: 0.25 }, desc: '+10 culture and 3 content here; luxuries make 25% more happiness everywhere.' },
    exchange:    { name: 'Global Exchange', cult: 4, gm: 0.5, tech: 'globalization', cost: 600, wonder: 1, fx: { goldMul: 0.15, routeBonus: 1 }, desc: '+50% gold here, +15% gold in every city and +1 trade on every trade route.' },
    cern:        { name: 'Large Hadron Collider', cult: 4, sm: 0.5, tech: 'particlephysics', cost: 620, wonder: 1, fx: { sciMul: 0.15 }, desc: '+15% science in every city you own and +50% here.' },
    greatzimbabwe:{ name: 'Great Zimbabwe', cult: 3, gm: 0.25, tech: 'currency', cost: 260, wonder: 1, fx: { routeBonus: 1 }, desc: '+25% gold here; each of your trade routes earns +1 trade.' },
    chichenitza: { name: 'Chichen Itza', cult: 3, faith: 2, calm: 2, tech: 'calendar', cost: 220, wonder: 1, fx: { templeFaith: 1 }, desc: 'Temples give +1 faith; +2 faith and 2 content citizens here.' },
    moai:        { name: 'Moai of Rapa Nui', cult: 4, coastal: 1, tech: 'mysticism', cost: 200, wonder: 1, fx: { coastT: 1 }, desc: 'Coastal cities get +1 trade. Coastal cities only.' },
    borobudur:   { name: 'Borobudur', cult: 3, faith: 4, tech: 'philosophy', cost: 260, wonder: 1, fx: { cityFaith: 1 }, desc: '+1 faith in every city you own; +4 faith here.' },
    alhambra:    { name: 'Alhambra', cult: 4, calm: 2, vet: 'land', tech: 'chivalry', cost: 320, wonder: 1, desc: 'Land units built here are veterans; 2 content citizens here.' },
    kilwa:       { name: 'Kilwa Kisiwani', cult: 3, gm: 0.15, coastal: 1, tech: 'navigation', cost: 320, wonder: 1, fx: { tradeMul: 0.15 }, desc: 'Trade routes give 15% more; +15% gold here. Coastal cities only.' },
    potala:      { name: 'Potala Palace', cult: 4, faith: 3, tech: 'theology', cost: 340, wonder: 1, fx: { gpMul: 0.15 }, desc: 'Great people come 15% faster; +3 faith here.' },
    tajmahal:    { name: 'Taj Mahal', cult: 6, tech: 'absolutism', cost: 400, wonder: 1, fx: { cityCul: 1 }, desc: '+1 culture in every city you own; +6 here.' },
    bigben:      { name: 'Big Ben', cult: 4, tech: 'economics', cost: 420, wonder: 1, fx: { buyDisc: 0.25 }, desc: 'Buying things costs 25% less.' },
    neuschwanstein:{ name: 'Neuschwanstein', cult: 6, calm: 3, tech: 'electricity', cost: 460, wonder: 1, fx: { luxMul: 0.15 }, desc: 'Luxuries make 15% more happiness everywhere; 3 content citizens here.' },
    redeemer:    { name: 'Christ the Redeemer', cult: 6, faith: 3, tech: 'radio', cost: 500, wonder: 1, fx: { templeContent: 1 }, desc: 'Temples make one more citizen content; +3 faith here.' },
    sydney:      { name: 'Sydney Opera House', cult: 12, calm: 3, coastal: 1, tech: 'miniaturization', cost: 560, wonder: 1, desc: '+12 culture and 3 content citizens here. Coastal cities only.' },
    spaceelevator:{ name: 'Space Elevator', cult: 6, sm: 0.25, tech: 'nanotubes', cost: 1000, wonder: 1, fx: { spaceProd: 0.5 }, desc: 'Spaceship parts are built 50% faster in every city; +25% science here.' },
    pisa:        { name: 'Leaning Tower of Pisa', cult: 4, tech: 'architecture', cost: 320, wonder: 1, fx: { gpMul: 0.2 }, desc: 'Great people come 20% faster in all your cities.' },
    montstmichel:{ name: 'Mont-Saint-Michel', cult: 3, faith: 3, tech: 'theology', cost: 300, wonder: 1, fx: { cityDef: 0.25 }, desc: 'Units in your cities get +25% defence; +3 faith here.' },
    djenne:      { name: 'Great Mosque of Djenn\u00e9', cult: 3, faith: 4, tech: 'monotheism', cost: 300, wonder: 1, fx: { missionaryCost: 0.5 }, desc: 'Missionaries cost half; +4 faith here.' },
    suez:        { name: 'Suez Canal', cult: 3, tech: 'industrialization', cost: 480, wonder: 1, coastal: 1, fx: { routeBonus: 1, shipMoves: 1 }, desc: 'Digs a channel from this city to the nearest other sea that ships can sail through; your ships get +1 move and trade routes +1 trade. Must be built on the coast.' },
    goldengate:  { name: 'Golden Gate Bridge', cult: 4, tech: 'steel', cost: 480, wonder: 1, fx: { coastT: 1, coastP: 1 }, desc: '+1 trade and +1 shield in every coastal city you own.' },
    threegorges: { name: 'Three Gorges Dam', cult: 3, tech: 'renewables', cost: 750, wonder: 1, desc: 'Every city you own on a river gets +25% production and is safe from floods.' },
    hubble:      { name: 'Hubble Space Telescope', cult: 4, sm: 0.25, tech: 'spaceflight', cost: 650, wonder: 1, fx: { sciMul: 0.1 }, desc: '+10% science in every city you own; +25% more here.' },
    burj:        { name: 'Burj Khalifa', cult: 6, tech: 'globalization', cost: 650, wonder: 1, fx: { goldMul: 0.2 }, desc: '+20% gold in every city you own.' },
    cancer:      { name: 'Cure for Cancer', cult: 4,        tech: 'geneticeng',    cost: 600, wonder: 1, desc: 'One more content citizen in every city in the world you own.' },

    /* unique buildings */
    forum:       { name: 'Forum',              civ: 'Romans',      replaces: 'market',       tech: 'currency',     cost: 60,  up: 0, gm: 0.5, lm: 0.5, calm: 1, desc: 'Marketplace that also makes 1 citizen content.' },
    burialtomb:  { name: 'Burial Tomb',        civ: 'Egyptians',   replaces: 'temple', faith: 1, tech: 'ceremonial',   cost: 30,  up: 0, calm: 3, desc: 'Temple that calms 3 citizens and costs no upkeep.' },
    academy:     { name: 'Imperial Academy',   civ: 'Chinese',     replaces: 'library',      tech: 'writing',      cost: 60,  up: 1, sm: 0.75, desc: 'Library with +75% science.' },
    satrapcourt: { name: "Satrap's Court",     civ: 'Persians',    replaces: 'courthouse',   tech: 'codeoflaws',   cost: 50,  up: 1, calm: 2, gm: 0.25, desc: 'Courthouse that calms 2 citizens and adds 25% gold.' },
    tradingpost: { name: 'Trading Post',       civ: 'Malians',     replaces: 'market',       tech: 'currency',     cost: 60,  up: 0, gm: 0.75, lm: 0.5, desc: 'Marketplace with +75% gold.' },
    dockyard:    { name: 'Royal Dockyard',     civ: 'English',     replaces: 'harbour',      tech: 'seafaring',    cost: 60,  up: 1, coastal: 1, oceanFood: 1, vet: 'sea', desc: 'Harbour whose new ships start as veterans.' },
    dojo:        { name: 'Dojo',               civ: 'Japanese',    replaces: 'barracks',     tech: null,           cost: 30,  up: 1, vet: 'land', heal: 1, calm: 1, desc: 'Barracks that also calms 1 citizen.' },
    floatinggardens: { name: 'Floating Gardens', civ: 'Aztecs',    replaces: 'granary',      tech: 'pottery',      cost: 40,  up: 1, granary: 1, food: 2, desc: 'Granary that adds 2 food.' },
    odeon:       { name: 'Odeon',              civ: 'Greeks',      replaces: 'amphitheatre', tech: 'construction', cost: 70,  up: 1, calm: 4, desc: 'Amphitheatre that calms 4 citizens for 1 gold.' },
    ordu:        { name: 'Ordu',               civ: 'Mongols',     replaces: 'barracks',     tech: null,           cost: 30,  up: 1, vet: 'land', desc: 'Barracks. Mongol horsemen already ride faster.' },
    meadhall:    { name: 'Mead Hall',          civ: 'Vikings',     replaces: 'temple', faith: 1, tech: 'ceremonial',   cost: 30,  up: 1, calm: 3, desc: 'Temple that calms 3 citizens.' },
    ikanda:      { name: 'Ikanda',             civ: 'Zulus',       replaces: 'barracks',     tech: null,           cost: 20,  up: 0, vet: 'land', desc: 'Barracks that is cheaper and free to run.' },
    bazaar:      { name: 'Grand Bazaar',       civ: 'Ottomans',    replaces: 'market',       tech: 'currency',     cost: 60,  up: 0, gm: 0.5, lm: 1, desc: 'Marketplace that doubles luxuries.' },
    kremlin:     { name: 'Kremlin',            civ: 'Russians',    replaces: 'walls',        tech: 'masonry',      cost: 40,  up: 0, def: 3, desc: 'City Walls that triple defence.' },
    terrace:     { name: 'Terrace Farm',       civ: 'Incas',       replaces: 'granary',      tech: 'pottery',      cost: 40,  up: 1, granary: 1, food: 2, desc: 'Granary that adds 2 food.' },
    madrasa:     { name: 'Madrasa',            civ: 'Arabs',       replaces: 'university',   tech: 'university',   cost: 120, up: 2, sm: 0.5, calm: 1, req: 'library', desc: 'University that also calms 1 citizen.' },
    salon:       { name: 'Salon',              civ: 'French',      replaces: 'amphitheatre', tech: 'construction', cost: 70,  up: 2, calm: 3, lm: 0.5, desc: 'Amphitheatre that adds 50% luxuries.' },
    hanse:       { name: 'Hanse',              civ: 'Germans',     replaces: 'bank',         tech: 'banking',      cost: 90,  up: 1, gm: 0.3, lm: 0.3, pm: 0.15, req: 'market', desc: 'Bank that adds 15% production.' },
    mission:     { name: 'Mission',            civ: 'Spanish',     replaces: 'temple', faith: 1, tech: 'ceremonial',   cost: 30,  up: 1, calm: 2, gm: 0.15, desc: 'Temple that adds 15% gold.' },
    stepwell:    { name: 'Stepwell',           civ: 'Indians',     replaces: 'aqueduct',     tech: 'construction', cost: 60,  up: 1, cap: 16, food: 1, desc: 'Aqueduct that adds 1 food.' },
    seowon:      { name: 'Seowon',             civ: 'Koreans',     replaces: 'university',   tech: 'university',   cost: 120, up: 2, sm: 0.75, req: 'library', desc: 'University with +75% science.' },
    royallib:    { name: 'Royal Library',      civ: 'Babylonians', replaces: 'library',      tech: 'writing',      cost: 60,  up: 1, sm: 0.75, desc: 'Library with +75% science.' },
    assembly:    { name: 'Assembly Plant',     civ: 'Americans',   replaces: 'factory',      tech: 'industrialization', cost: 140, up: 3, pm: 0.75, pollutes: 1, desc: 'Factory with +75% production.' },
    stele:       { name: 'Stele',              civ: 'Ethiopians',  replaces: 'temple', faith: 1, tech: 'ceremonial',   cost: 30,  up: 1, calm: 2, sm: 0.1, desc: 'Temple that adds 10% science.' }
  },

  /* Nations. style = city art; fx = unique ability effects understood by the engine. */
  CIVS: [
    { name: 'Romans', land: 'Rome', leader: 'Augustus', color: '#c23a2b', flag: 'rome', style: 'classical',
      ability: { name: 'All Roads Lead to Rome', desc: 'Workers build roads and railroads twice as fast.', fx: { roadSpeed: 2 } }, uu: 'legion', ub: 'forum',
      cities: ['Roma','Antium','Cumae','Neapolis','Ravenna','Arretium','Mediolanum','Capua','Ostia','Tarentum','Brundisium','Verona','Aquileia','Pompeii','Genua','Florentia'] },
    { name: 'Egyptians', land: 'Egypt', leader: 'Hatshepsut', color: '#e0a526', flag: 'egypt', style: 'babylonian',
      ability: { name: 'Monument Builders', desc: '+25% production when building wonders.', fx: { wonderProd: 0.25 } }, uu: 'warchariot', ub: 'burialtomb',
      cities: ['Thebes','Memphis','Heliopolis','Elephantine','Alexandria','Giza','Abydos','Avaris','Akhetaten','Buto','Edfu','Asyut','Sais','Tanis','Bubastis','Hermopolis'] },
    { name: 'Chinese', land: 'China', leader: 'Qin Shi Huang', color: '#2f9a68', flag: 'china', style: 'asian',
      ability: { name: 'Middle Kingdom', desc: 'Units in your cities get +25% defence, and City Walls cost half.', fx: { cityDef: 0.25, cheapWalls: 1 } }, uu: 'chukonu', ub: 'academy',
      cities: ['Chang’an','Luoyang','Nanjing','Kaifeng','Hangzhou','Beijing','Chengdu','Guangzhou','Suzhou','Anyang','Linzi','Handan','Yangzhou','Wuchang','Dunhuang','Kashgar'] },
    { name: 'Persians', land: 'Persia', leader: 'Cyrus', color: '#8350b8', flag: 'iran_ancient', style: 'babylonian',
      ability: { name: 'Satrapies', desc: 'One more content citizen in every city.', fx: { content: 1 } }, uu: 'immortal', ub: 'satrapcourt',
      cities: ['Pasargadae','Persepolis','Susa','Ecbatana','Ctesiphon','Sardis','Tarsus','Bactra','Gordium','Isfahan','Merv','Shiraz','Rhagae','Gabae','Arbela','Hecatompylos'] },
    { name: 'Malians', land: 'Mali', leader: 'Mansa Musa', color: '#ee7a2c', flag: 'mali', style: 'tropical',
      ability: { name: 'Gold of Mali', desc: '+25% gold in every city; desert tiles give +1 trade.', fx: { goldMul: 0.25, desertTrade: 1 } }, uu: 'mandekalu', ub: 'tradingpost',
      cities: ['Niani','Timbuktu','Gao','Djenné','Walata','Kangaba','Koumbi Saleh','Kukiya','Mopti','Ségou','Kayes','Taghaza','Tadmekka','Kong','Bamako','Sikasso'] },
    { name: 'English', land: 'England', leader: 'Elizabeth', color: '#3461c4', flag: 'england', style: 'celtic',
      ability: { name: 'Sun Never Sets', desc: 'All ships get +1 move.', fx: { shipMoves: 1 } }, uu: 'shipline', ub: 'dockyard',
      cities: ['London','York','Nottingham','Hastings','Canterbury','Coventry','Warwick','Winchester','Bristol','Oxford','Cambridge','Norwich','Exeter','Durham','Lincoln','Dover'] },
    { name: 'Japanese', land: 'Japan', leader: 'Tokugawa', color: '#efebe2', flag: 'japan', style: 'asian',
      ability: { name: 'Bushido', desc: 'Land units attack with +15% strength.', fx: { attackMul: 0.15 } }, uu: 'samurai', ub: 'dojo',
      cities: ['Kyoto','Edo','Osaka','Nara','Kamakura','Nagasaki','Sendai','Kanazawa','Hiroshima','Nagoya','Sakai','Hakata','Himeji','Kagoshima','Hakodate','Matsue'] },
    { name: 'Aztecs', land: 'Aztec Empire', leader: 'Montezuma', color: '#17a7a3', flag: 'aztec', style: 'tropical',
      ability: { name: 'Flower War', desc: 'Every enemy unit you defeat brings 15 gold.', fx: { plunder: 15 } }, uu: 'jaguar', ub: 'floatinggardens',
      cities: ['Tenochtitlan','Texcoco','Tlacopan','Tlatelolco','Xochimilco','Coyoacan','Chalco','Cholula','Teotenango','Teotihuacan','Tlaxcala','Malinalco','Tollan','Cuauhnahuac','Iztapalapa','Huexotla'] },
    { name: 'Greeks', land: 'Greece', leader: 'Pericles', color: '#86bde9', flag: 'greece', style: 'classical',
      ability: { name: 'Hellenic League', desc: '+15% science, and rivals start out friendlier.', fx: { sciMul: 0.15, charm: 15 } }, uu: 'hoplite', ub: 'odeon',
      cities: ['Athens','Sparta','Corinth','Argos','Delphi','Olympia','Miletus','Ephesus','Rhodes','Syracuse','Knossos','Megara','Pylos','Mycenae','Byzantium','Massalia'] },
    { name: 'Mongols', land: 'Mongolia', leader: 'Genghis Khan', color: '#7a5230', flag: 'mongolia', style: 'asian',
      ability: { name: 'The Horde', desc: 'Mounted units get +1 move and +25% attack.', fx: { mountedMoves: 1, mountedAtk: 0.25 } }, uu: 'keshik', ub: 'ordu',
      cities: ['Karakorum','Avarga','Khanbaliq','Shangdu','Beshbalik','Turfan','Hami','Almaliq','Sarai','Kara-Khoto','Otrar','Bukhara','Samarkand','Khovd','Erdene Zuu','Ulaanbaatar'] },
    { name: 'Vikings', land: 'Scandinavia', leader: 'Harald Hardrada', color: '#5d7f99', flag: 'viking', style: 'celtic',
      ability: { name: 'Raiders', desc: 'Land units can attack straight from ships, and each victory brings 10 gold.', fx: { amphibious: 1, plunder: 10 } }, uu: 'longship', ub: 'meadhall',
      cities: ['Trondheim','Kaupang','Hedeby','Birka','Uppsala','Roskilde','Ribe','Bergen','Dublin','Reykjavik','Sigtuna','Lund','Visby','Stavanger','Oslo','Aarhus'] },
    { name: 'Zulus', land: 'Zululand', leader: 'Shaka', color: '#6e8b2f', flag: 'zulu', style: 'tropical',
      ability: { name: 'Impi Regiments', desc: 'Military units cost 20% fewer shields.', fx: { unitCost: 0.8 } }, uu: 'impi', ub: 'ikanda',
      cities: ['Ulundi','kwaBulawayo','Nobamba','Dukuza','Ondini','Mgungundlovu','Eshowe','Nongoma','Empangeni','Mahlabatini','Nkandla','Melmoth','Hlobane','Isandlwana','Babanango','Mtubatuba'] },
    { name: 'Ottomans', land: 'Ottoman Empire', leader: 'Suleiman', color: '#8e1d4f', flag: 'ottoman', style: 'babylonian',
      ability: { name: 'Gunpowder Empire', desc: 'Gunpowder units attack with +25% strength.', fx: { gunAtk: 0.25 } }, uu: 'janissary', ub: 'bazaar',
      cities: ['Istanbul','Bursa','Edirne','Konya','Ankara','Izmir','Trabzon','Sivas','Kayseri','Antalya','Sofia','Belgrade','Salonica','Erzurum','Diyarbakir','Adana'] },
    { name: 'Russians', land: 'Russia', leader: 'Catherine', color: '#c7c9d6', flag: 'russia', style: 'celtic',
      ability: { name: 'Mother Russia', desc: 'Tundra gives +1 food and +1 shield; units in your territory get +25% defence.', fx: { tundra: 1, homeDef: 0.25 } }, uu: 'cossack', ub: 'kremlin',
      cities: ['Moscow','Novgorod','Kiev','Vladimir','St Petersburg','Kazan','Smolensk','Tver','Yaroslavl','Pskov','Tula','Rostov','Arkhangelsk','Nizhny Novgorod','Samara','Omsk'] },
    { name: 'Incas', land: 'Tawantinsuyu', leader: 'Pachacuti', color: '#f0d34a', flag: 'inca', style: 'tropical',
      ability: { name: 'Great Andean Road', desc: 'Hills and mountains cost 1 move; hills give +1 food.', fx: { hillsMove: 1, hillsFood: 1 } }, uu: 'slinger', ub: 'terrace',
      cities: ['Cusco','Machu Picchu','Quito','Ollantaytambo','Vilcabamba','Pisac','Cajamarca','Tumbes','Huanuco','Arequipa','Tiwanaku','Vitcos','Huamachuco','Pachacamac','Tambo Colorado','Chan Chan'] },
    { name: 'Arabs', land: 'Arabia', leader: 'Harun al-Rashid', color: '#5ecb6b', flag: 'arab', style: 'babylonian',
      ability: { name: 'Caravan Cities', desc: 'Trade routes give 50% more, and Caravans cost 25% less.', fx: { tradeMul: 0.5, caravanCost: 0.75 } }, uu: 'camelarcher', ub: 'madrasa',
      cities: ['Mecca','Medina','Damascus','Baghdad','Cairo','Basra','Kufa','Mosul','Aleppo','Jerusalem','Fez','Tunis','Sana’a','Muscat','Jeddah','Tripoli'] },
    { name: 'French', land: 'France', leader: 'Napoleon', color: '#2b3f8f', flag: 'france', style: 'celtic',
      ability: { name: 'Grande Nation', desc: 'Revolutions take a single turn, and luxuries are worth 50% more.', fx: { fastRevolution: 1, luxMul: 0.5 } }, uu: 'guard', ub: 'salon',
      cities: ['Paris','Orléans','Lyon','Marseille','Bordeaux','Rouen','Toulouse','Reims','Nantes','Tours','Avignon','Strasbourg','Lille','Dijon','Rennes','Brest'] },
    { name: 'Germans', land: 'Germany', leader: 'Bismarck', color: '#6b6b6b', flag: 'germany', style: 'celtic',
      ability: { name: 'Industrial Might', desc: '+15% production in every city.', fx: { prodMul: 0.15 } }, uu: 'panzer', ub: 'hanse',
      cities: ['Berlin','Hamburg','Munich','Cologne','Frankfurt','Aachen','Nuremberg','Dresden','Leipzig','Bremen','Hanover','Stuttgart','Lübeck','Mainz','Trier','Augsburg'] },
    { name: 'Spanish', land: 'Spain', leader: 'Isabella', color: '#f2b8c6', flag: 'spain', style: 'classical',
      ability: { name: 'New World Riches', desc: 'Cities founded on other continents start at size 3; captured cities yield double loot.', fx: { overseasSize: 3, plunderCities: 1 } }, uu: 'conquistador', ub: 'mission',
      cities: ['Madrid','Toledo','Seville','Barcelona','Valencia','Córdoba','Granada','Zaragoza','Salamanca','Burgos','Málaga','Cádiz','León','Valladolid','Bilbao','Murcia'] },
    { name: 'Indians', land: 'India', leader: 'Ashoka', color: '#d65f9a', flag: 'india', style: 'asian',
      ability: { name: 'Dharma', desc: 'Cities with a Temple get one more content citizen.', fx: { templeContent: 1 } }, uu: 'elephant', ub: 'stepwell',
      cities: ['Delhi','Pataliputra','Varanasi','Agra','Ujjain','Kanchipuram','Mumbai','Kolkata','Hyderabad','Madurai','Vijayanagara','Lahore','Jaipur','Mysore','Ayodhya','Thanjavur'] },
    { name: 'Koreans', land: 'Korea', leader: 'Sejong', color: '#9fd0c8', flag: 'korea', style: 'asian',
      ability: { name: 'Scholars of the Jade Hall', desc: '+25% science in every city.', fx: { sciMul: 0.25 } }, uu: 'turtleship', ub: 'seowon',
      cities: ['Seoul','Gyeongju','Busan','Kaesong','Pyongyang','Gwangju','Daegu','Incheon','Jeonju','Suwon','Cheongju','Gongju','Andong','Ulsan','Wonsan','Hamhung'] },
    { name: 'Babylonians', land: 'Babylonia', leader: 'Hammurabi', color: '#3aa0d0', flag: 'babylon', style: 'babylonian',
      ability: { name: 'Cradle of Learning', desc: 'Start with a free technology; +10% science.', fx: { freeTech: 1, sciMul: 0.1 } }, uu: 'bowman', ub: 'royallib',
      cities: ['Babylon','Ur','Uruk','Nippur','Kish','Lagash','Eridu','Sippar','Larsa','Isin','Borsippa','Akkad','Mari','Ashur','Umma','Kutha'] },
    { name: 'Americans', land: 'America', leader: 'Lincoln', color: '#c79bf2', flag: 'usa', style: 'european',
      ability: { name: 'Manifest Destiny', desc: 'Settlers cost a third less, and every unit sees one tile further.', fx: { settlerCost: 0.67, sight: 1 } }, uu: 'minuteman', ub: 'assembly',
      cities: ['Washington','New York','Boston','Philadelphia','Atlanta','Chicago','Seattle','San Francisco','Los Angeles','Houston','Denver','New Orleans','Detroit','Miami','St Louis','Baltimore'] },
    { name: 'Ethiopians', land: 'Ethiopia', leader: 'Menelik', color: '#b0d84a', flag: 'ethiopia', style: 'tropical',
      ability: { name: 'Lion of Judah', desc: 'Units in your territory get +30% defence.', fx: { homeDef: 0.3 } }, uu: 'mehalsefari', ub: 'stele',
      cities: ['Aksum','Gondar','Lalibela','Addis Ababa','Harar','Adwa','Mekele','Dire Dawa','Bahir Dar','Jimma','Debre Markos','Dessie','Adigrat','Shire','Yeha','Debre Birhan'] },
    { name: 'Dutch', land: 'the Netherlands', leader: 'William of Orange', color: '#e8781e', flag: 'netherlands', style: 'european',
      ability: { name: 'Polders', desc: 'Coastal cities get +1 food; +5% gold.', fx: { coastF: 1, goldMul: 0.05 } }, uu: 'seabeggar', ub: 'beurs',
      cities: ['Amsterdam','Rotterdam','Utrecht','Haarlem','Leiden','Delft','Groningen','Middelburg','Dordrecht','Zwolle','Maastricht','Nijmegen','Arnhem','Breda','Alkmaar','Hoorn'] },
    { name: 'Portuguese', land: 'Portugal', leader: 'John II', color: '#2a7a4a', flag: 'portugal', style: 'european',
      ability: { name: 'Age of Discovery', desc: 'Ships get +1 move; trade routes give +1 trade each.', fx: { shipMoves: 1, routeBonus: 1 } }, uu: 'nau', ub: 'feitoria',
      cities: ['Lisboa','Porto','Coimbra','Braga','Evora','Faro','Aveiro','Setubal','Viseu','Guimaraes','Funchal','Leiria','Beja','Tavira','Lagos','Sagres'] },
    { name: 'Polish', land: 'Poland', leader: 'Casimir the Great', color: '#d8364a', flag: 'poland', style: 'european',
      ability: { name: 'Golden Liberty', desc: 'Two more cities before size brings unhappiness; +1 culture in every city.', fx: { empireFree: 2, cityCul: 1 } }, uu: 'wingedhussar', ub: 'clothhall',
      cities: ['Krakow','Warszawa','Gniezno','Poznan','Wroclaw','Gdansk','Lublin','Torun','Plock','Sandomierz','Lodz','Lwow','Wilno','Kalisz','Bydgoszcz','Szczecin'] },
    { name: 'Byzantines', land: 'Byzantium', leader: 'Theodora', color: '#7a3a9a', flag: 'byzantium', style: 'classical',
      ability: { name: 'Purple Born', desc: '+1 faith in every city; City Walls cost half as much.', fx: { cityFaith: 1, cheapWalls: 1 } }, uu: 'cataphract', ub: 'hippodrome',
      cities: ['Constantinople','Thessalonica','Nicaea','Trebizond','Antioch','Amorium','Smyrna','Nicomedia','Adrianople','Chalcedon','Mistra','Dyrrachium','Sinope','Attaleia','Cherson','Iconium'] },
    { name: 'Khmer', land: 'the Khmer Empire', leader: 'Jayavarman VII', color: '#c8963a', flag: 'khmer', style: 'asian',
      ability: { name: 'Grand Barays', desc: 'Temples calm 1 more citizen and give +1 faith.', fx: { templeContent: 1, templeFaith: 1 } }, uu: 'domrey', ub: 'prasat',
      cities: ['Yasodharapura','Hariharalaya','Koh Ker','Banteay Srei','Preah Khan','Sambor Prei Kuk','Phimai','Lopburi','Wat Phu','Banteay Chhmar','Beng Mealea','Prei Nokor','Angkor Borei','Kampong Svay','Ta Prohm','Prasat Hin'] },
    { name: 'Celts', land: 'the Celtic lands', leader: 'Boudica', color: '#3a8a5a', flag: 'celts', style: 'celtic',
      ability: { name: 'Druid Lore', desc: 'Units heal 1 more a turn; +1 faith in every city.', fx: { healPlus: 1, cityFaith: 1 } }, uu: 'gaesatae', ub: 'oppidum',
      cities: ['Alesia','Bibracte','Gergovia','Camulodunum','Emain Macha','Tara','Dun Aengus','Cashel','Avaricum','Lutetia','Cenabum','Durocortorum','Eburacum','Lindum','Isca','Deva'] }    ,
    { name: 'Maya', land: 'the Maya lowlands', leader: 'Lady Six Sky', color: '#e0562e', flag: 'maya', style: 'tropical',
      ability: { name: 'The Long Count', desc: '+5% science; when the long count turns over (5 turns in every 20), +50% science.', fx: { sciMul: 0.05, calendar: 1 } }, uu: 'holkan', ub: 'egroup',
      cities: ['Mutal', 'Calakmul', 'Palenque', 'Copán', 'Caracol', 'Yaxchilan', 'Naranjo', 'Uxmal', 'Mayapan', 'Tulum', 'Cobá', 'Piedras Negras', 'Quiriguá', 'Bonampak', 'Dzibilchaltun', 'El Mirador'] },
    { name: 'Carthaginians', land: 'Carthage', leader: 'Dido', color: '#5a1f5f', flag: 'carthage', style: 'babylonian',
      ability: { name: 'Phoenician Heritage', desc: 'Harbours cost half; each trade route gives +1 trade.', fx: { cheapHarbour: 1, routeBonus: 1 } }, uu: 'quinquereme', ub: 'cothon',
      cities: ['Carthage', 'Utica', 'Hadrumetum', 'Leptis Magna', 'Gades', 'Motya', 'Panormus', 'Lilybaeum', 'Carthago Nova', 'Hippo Regius', 'Tingis', 'Sabratha', 'Thapsus', 'Kerkouane', 'Ebusus', 'Malaca'] },
    { name: 'Vietnamese', land: 'Đại Việt', leader: 'Bà Triệu', color: '#d8c23a', flag: 'vietnam', style: 'asian',
      ability: { name: 'Nine Dragon River Delta', desc: 'Units in jungle, marsh and forest get +25% defence.', fx: { wildDef: 0.25 } }, uu: 'voichien', ub: 'thanh',
      cities: ['Thăng Long', 'Huế', 'Cổ Loa', 'Hội An', 'Hoa Lư', 'Gia Định', 'Đà Nẵng', 'Vinh', 'Nha Trang', 'Hải Phòng', 'Thanh Hóa', 'Quy Nhơn', 'Mỹ Sơn', 'Óc Eo', 'Cần Thơ', 'Lạng Sơn'] },
    { name: 'Polynesians', land: 'the islands of the Pacific', leader: 'Kupe', color: '#18b8c8', flag: 'polynesia', style: 'tropical',
      ability: { name: 'Wayfinders', desc: 'Ships get +1 move; coastal cities get +1 food. The Waka can cross the open ocean from the start.', fx: { shipMoves: 1, coastF: 1 } }, uu: 'waka', ub: 'marae',
      cities: ['Hawaiki', 'Raiatea', 'Tongatapu', 'Upolu', 'Rangiroa', 'Nuku Hiva', 'Rapa Nui', 'Rarotonga', 'Hilo', 'Lahaina', 'Mangareva', 'Taputapuātea', 'Mangaia', 'Kona', 'Hiva Oa', 'Aitutaki'] },
    { name: 'Swahili', land: 'the Swahili coast', leader: 'al-Hasan ibn Sulaiman', color: '#b86a3a', flag: 'swahili', style: 'babylonian',
      ability: { name: 'Monsoon Trade', desc: 'Trade routes give 30% more, and +10% gold.', fx: { tradeMul: 0.3, goldMul: 0.1 } }, uu: 'mtepe', ub: 'coralhouse',
      cities: ['Kilwa Kisiwani', 'Mombasa', 'Unguja', 'Lamu', 'Malindi', 'Sofala', 'Pate', 'Mogadishu', 'Gedi', 'Pemba', 'Mafia', 'Bagamoyo', 'Barawa', 'Siyu', 'Takwa', 'Ngazidja'] },
    { name: 'Hungarians', land: 'Hungary', leader: 'Matthias Corvinus', color: '#4a5a20', flag: 'hungary', style: 'european',
      ability: { name: 'Pearl of the Danube', desc: 'Cities on a river get +2 production; mounted units get +15% attack.', fx: { riverCityP: 2, mountedAtk: 0.15 } }, uu: 'blackarmy', ub: 'thermalbath',
      cities: ['Esztergom', 'Buda', 'Pest', 'Székesfehérvár', 'Pécs', 'Debrecen', 'Szeged', 'Győr', 'Eger', 'Kassa', 'Pozsony', 'Kolozsvár', 'Visegrád', 'Tokaj', 'Veszprém', 'Sopron'] },
    { name: 'Swedes', land: 'Sweden', leader: 'Kristina', color: '#2058b0', flag: 'sweden', style: 'european',
      ability: { name: 'Nobel Prize', desc: 'Great people come 25% faster; +5% science.', fx: { gpMul: 0.25, sciMul: 0.05 } }, uu: 'carolean', ub: 'royalacademy',
      cities: ['Stockholm', 'Gävle', 'Göteborg', 'Kalmar', 'Kristianstad', 'Helsingborg', 'Malmö', 'Västerås', 'Örebro', 'Norrköping', 'Linköping', 'Jönköping', 'Falun', 'Umeå', 'Luleå', 'Karlskrona'] },
    { name: 'Mapuche', land: 'Wallmapu', leader: 'Lautaro', color: '#6a8ae8', flag: 'mapuche', style: 'tropical',
      ability: { name: 'Toqui', desc: 'Units attack with +25% strength against nations in a golden age; units in your territory get +15% defence.', fx: { goldenFoe: 0.25, homeDef: 0.15 } }, uu: 'malon', ub: 'chemamull',
      cities: ['Arauco', 'Purén', 'Tirúa', 'Angol', 'Cañete', 'Temuco', 'Villarrica', 'Ainil', 'Osorno', 'Imperial', 'Lumaco', 'Traiguén', 'Collipulli', 'Loncoche', 'Lonquimay', 'Pucón'] },
    { name: 'Hittites', land: 'Hatti', leader: 'Šuppiluliuma', color: '#8a3a10', flag: 'hittites', style: 'babylonian',
      ability: { name: 'Iron of Hattusa', desc: 'Forges cost half; +10% production.', fx: { cheapForge: 1, prodMul: 0.1 } }, uu: 'hchariot', ub: 'liongate',
      cities: ['Hattusa', 'Kanesh', 'Sapinuwa', 'Šamuḫa', 'Kuššara', 'Nerik', 'Arinna', 'Karkemish', 'Tarhuntassa', 'Zippalanda', 'Ankuwa', 'Hakpiš', 'Kizzuwatna', 'Ḫalpa', 'Hurma', 'Purušḫanda'] },
    { name: 'Venetians', land: 'the Most Serene Republic', leader: 'Enrico Dandolo', color: '#b01838', flag: 'venice', style: 'european',
      ability: { name: 'La Serenissima', desc: 'The capital makes 50% more gold; each trade route gives +1 trade.', fx: { capitalGold: 0.5, routeBonus: 1 } }, uu: 'galleass', ub: 'arsenale',
      cities: ['Venezia', 'Padua', 'Belluno', 'Treviso', 'Vicenza', 'Zara', 'Candia', 'Negroponte', 'Corfu', 'Bergamo', 'Brescia', 'Spalato', 'Modone', 'Famagusta', 'Chioggia', 'Rovigo'] },
    { name: 'Kush', land: 'Kush', leader: 'Amanirenas', color: '#e0c088', flag: 'kush', style: 'babylonian',
      ability: { name: 'Land of the Bow', desc: 'Archers and their kind attack with +25% strength; +5% production.', fx: { bowAtk: 0.25, prodMul: 0.05 } }, uu: 'pitati', ub: 'nubianpyramid',
      cities: ['Meroë', 'Napata', 'Kerma', 'Jebel Barkal', 'Musawwarat', 'Naqa', 'Kawa', 'Sanam', 'Soba', 'Faras', 'Qasr Ibrim', 'Dongola', 'Semna', 'Buhen', 'Amara', 'Tabo'] },
    { name: 'Brazilians', land: 'Brazil', leader: 'Pedro II', color: '#20a020', flag: 'brazil', style: 'european',
      ability: { name: 'Amazônia', desc: 'Each jungle tile a city works gives +1 culture (up to +4 a city).', fx: { jungleCul: 1 } }, uu: 'minasgeraes', ub: 'sambaschool',
      cities: ['Rio de Janeiro', 'São Paulo', 'Salvador', 'Recife', 'Belém', 'Manaus', 'Ouro Preto', 'Porto Alegre', 'Fortaleza', 'Curitiba', 'Belo Horizonte', 'Brasília', 'Santos', 'Olinda', 'São Luís', 'Natal'] }
  ]
};
/* the unique units and buildings of the later nations are written as changes to the thing they replace (base) */
(function () {
  [RULES.UNITS, RULES.BUILDINGS].forEach(function (T) {
    Object.keys(T).forEach(function (k) {
      var u = T[k]; if (!u.base) return;
      var b = T[u.base], o = {}; for (var f in b) o[f] = b[f]; for (var g in u) o[g] = u[g];
      delete o.base; if (o.coast === 0) delete o.coast; T[k] = o;
    });
  });
  var CP = RULES.CITYPATH.kinds;
  Object.keys(CP).forEach(function (k) { var K = CP[k], b = { name: K.name, path: 1, tech: 'nobuild', cost: 0, up: 0, desc: K.desc };
    ['sm', 'gm', 'lm', 'pm', 'cult', 'faith', 'calm'].forEach(function (f) { if (K[f]) b[f] = K[f]; }); RULES.BUILDINGS['path_' + k] = b; });
  ['archer', 'crossbowman', 'bowman', 'chukonu'].forEach(function (k) { if (RULES.UNITS[k]) RULES.UNITS[k].bow = 1; });
})();
/* each district is also a buildable item (d_campus, d_holy, ...) so it appears in a city's build list */
(function () {
  var D = RULES.DISTRICTS;
  Object.keys(D).forEach(function (k) {
    RULES.BUILDINGS['d_' + k] = { name: D[k].name, district: k, tech: D[k].tech, cost: D[k].cost, up: 1, desc: D[k].desc + ' District.' };
  });
})();
