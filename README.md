# Chronicle of Nations

A turn-based historical strategy game in the tradition of Civilization II, with ideas from later games in the series. It runs entirely in the browser: plain HTML and JavaScript, with no dependencies and nothing to build before you play.

## Playing

The game loads its artwork with `fetch`, so it needs to be served over HTTP rather than opened as a file. From the repository folder:

```
python3 -m http.server 8000
```

Then open http://localhost:8000. If the artwork can't load, the game falls back to its own hand-drawn graphics. You can also switch between the two styles in the Menu.

The game is designed for PC (mouse and keyboard). Press **F1** in game for the Civilopedia, and see **Menu → How to play** for the keys.

**Install as an app:** in Chrome or Edge, use "Install as an app" on the start screen (or in the Menu, or the install icon in the address bar). The game then opens in its own window and plays offline; it updates itself the next time it is opened online.

**Keyboard only:** every key can be changed in **Keys** (press the key's button, then the new key; a key already in use swaps over). **F2** puts a cursor on the map that the arrow keys move and **Enter** clicks, **Tab** moves between buttons, and **Enter** presses the main button of any window.

## Features

- **Nations:** 42 nations, each with a unique ability, unit and building, and stylised leader portraits. The newest twelve: the Maya, Carthaginians, Vietnamese, Polynesians, Swahili, Hungarians, Swedes, Mapuche, Hittites, Venetians, Kush and Brazilians.
- **Research:** 110 technologies across seven eras, from Bronze Working to Climate Engineering (the Information Age brings Artificial Intelligence, Quantum Computing, Genomics, Nanotechnology, Carbon Nanotubes and more), including side branches such as Calendar, Drama and Poetry, Civil Service, Architecture, Guilds, Printing Press, Humanism, Acoustics, Absolutism, Military Science, Natural History, Mass Media, Globalization and Particle Physics. Costs follow a curve tuned to the size of the tree, so new branches (or a mod's) don't make the game longer.
- **Military:** land, sea and air units, including aircraft with fuel and carriers. Units earn experience and choose from 23 promotions; battles bring Great Generals, who lead armies and build citadels.
- **Wonders:** 62 wonders (including Stonehenge, the Oracle, the Colosseum, Petra, Angkor Wat, the Forbidden Palace, Notre Dame, Hagia Sophia, the Porcelain Tower, Versailles, the Louvre, the Panama Canal, the Taj Mahal, Great Zimbabwe, Chichen Itza, the Sydney Opera House, the Large Hadron Collider and the Space Elevator), each announced with an original picture drawn in code, a quotation and a fanfare; the camera visits the city when you can see it. Lost races refund shields or gold, advisors warn when a rival is close to finishing a wonder you're building, and Reports has a wonder gallery.
- **Vassals:** a nation beaten badly in war can surrender as a vassal: it pays tribute, fights its master's wars and may later break free.
- **Archaeology:** battles, ruins, camps and old villages leave dig sites; Archaeologists dig up Artifacts for Museums.
- **Resources:** strategic resources come in amounts (each source supports a number of units), and holding most of a luxury gives a monopoly bonus.
- **Migration:** people leave unhappy or starving cities for happier ones, even across borders.
- **Leaders:** leader portraits change with their mood, in an audience hall, with lines that fit their temperament and grievances.
- **Tech tree:** a zoomable map of every technology, showing everything each one gives (units, buildings, wonders, districts, governments, policy cards, worker actions, resources revealed and other effects); a dozen techs also give a lasting bonus. Set a research goal and your scholars head for it.
- **Espionage** (optional rule): station Diplomats and Spies in rival cities for multi-turn missions, and in your own as counter-agents.
- **Deals over time:** gold every turn and research agreements, which can be cancelled.
- **Corporations:** found companies on your resources; their branches spread and earn gold.
- **Great disasters:** volcanoes, hurricanes and tsunamis, announced a turn ahead.
- **Civil war:** large, unhappy empires can split into a new nation.
- **City focus:** trade, learning, faith, war, growth or industry.
- **Leader succession** (optional rule): leaders die, heirs take over; you choose your heir's strength.
- **World news:** a newspaper in each era's style reports the events you know of.
- **Presentation:** a drawn panorama of each city, battle animations, seasons and weather on the map, and music shaped by your culture. The unexplored world is an old map that the known land fades into; coasts have shallows and surf, the sea glints, nations' borders glow with their colours, cities grow and change with their size, era and culture, districts have their own buildings, roads are paved and railways laid with sleepers in later ages, units cast shadows and step as they march, and dusk and night come round every few turns with lamps in the cities. The screens take on the look of the age: parchment, an illuminated book, a printed page, then glass. Moving water and day and night can be turned off in the Menu.
- **Sea resources:** fish, whales, crabs, pearls, coral and offshore oil; sea resources count as soon as they lie inside your borders.
- **Unit classes and ranged combat:** units are melee, ranged, siege, mounted, armour, naval, naval ranged or air. Archers, siege engines, artillery and gunships shoot from a distance (artillery, howitzers, cruisers and battleships two tiles) and take no damage back.
- **Open borders** (optional rule): units cannot enter the land of a nation at peace without an open-borders agreement, agreed in Talks for 30 turns (allies and vassals are open; diplomats, explorers, caravans, missionaries and Great People may always pass). Units left inside closed borders are sent home.
- **Conveniences:** a detailed odds preview (win chance, expected damage, every modifier), heal until healed, guard, auto-explore by land and sea, multi-unit selection with Shift-click, undo for a move that revealed nothing, repeat builds, map overlays (yields, resources, political borders, units at risk, good city sites), suggested city sites whenever a settler is selected, a warning before ending a turn with idle cities, a clickable turn report (finished, grown, threatened), rotating autosaves of the last five turns, and a key sheet on **?**.
- **Hall of Fame:** finished games and 25 achievements are kept in your browser, and each game ends with your nation's story as a timeline.
- **Maps:**
  - Worlds are globes by default: the map wraps east to west, so you can sail round the world, and the poles are closed by ice that nothing can cross (choose a flat world in Advanced settings; old saves stay flat).
  - Generated worlds from Small to Titanic (200×128, about 25,600 tiles) with up to 24 nations: Continents, One landmass, Small continents, Archipelago, Old & New World, Inland sea, Highlands, Lakeland, Serpent (one long winding continent), Shattered lands (one land cut by narrow straits), Mirrored (an exact mirror image east and west, with nations in matching pairs), Hemispheres, Ice age, Islands and a continent, Fractal or Random, or a custom size (any width 30–240 and height 20–160). Every world varies its shapes, mountain chains, lakes and rivers.
  - The real Earth (80×50 or 160×90), with every nation starting in its historical homeland.
- **Terrain and resources:** rivers, jungle, swamp, glacier and deep ocean. Strategic resources gate units, luxuries make citizens content, and nations can trade them.
- **Workers:** roads, railroads, farms, mines, fortresses and airbases. Engineers can transform terrain.
- **Cities:** happiness and civil disorder, governments, trade routes and caravans, and pollution with global warming.
- **Culture:** borders that grow outward a tile at a time as culture builds up, Great People and celebrations.
- **Loyalty and governors:** big foreign cities nearby pull your border cities away; a city whose loyalty reaches 0 rebels and joins its neighbour. Seven governors (Steward, Treasurer, Marshal, Scholar, Cleric, Architect, Envoy), each with three promotions, earned from technologies and golden ages.
- **Diplomacy:** treaties, alliances, technology and resource trades, tribute, and diplomats and spies.
- **Leaders:** each has a temperament (warlike, devout, scholarly, seafaring and so on) that shapes what they build, research and fight for, a historical agenda and a hidden one. Leaders remember grievances (wars declared, cities taken, broken alliances, spying, settling too close), and so do the nations who watched; a war on someone who has wronged you is justified. Talk to a leader to see exactly why they feel as they do.
- **World Congress:** from the Medieval era the nations vote on resolutions every 30 turns: luxury bans, trade embargoes, condemnations, a world religion, arms control, patronage of the arts, climate accords and more. City-state allies bring extra delegates. Emergencies band the nations together against a conqueror or a hegemon, and competitions (World Games, Scientific Exposition, World's Fair, Grand Tour) award prizes.
- **City-states:** 32 historical city-states (Venice, Carthage, Samarkand, Kilwa, Malacca and more), 4 to 12 per game, in their real places on the Earth map. Maritime, mercantile, cultured and militaristic ones reward their friends and their one ally; win influence with gifts of gold or units, quests and protection, and race your rivals for their alliance, their resources and their UN votes. Conquering one outrages all the others; take it back from its conqueror and you can set it free. Each has a unique bonus for its ally (Venice: +2 trade per trade route; Benin: veteran land units), allies fight at your side in your wars, and a strong neighbour can demand tribute.
- **Natural wonders:** 23 landmarks such as Kilimanjaro, the Great Barrier Reef, Uluru, Lake Baikal, the Salar de Uyuni and Mount Roraima, in their real places on the Earth map, with extra yields and culture, gold for whoever finds each first, and a power of their own (Kilimanjaro feeds the land around it, the Galápagos boost science, Pamukkale heals armies, Krakatoa erupts).
- **Religion:** faith from temples, cathedrals and holy places; pantheons; Great Prophets who found one of a limited number of religions (Buddhism, Christianity, Hinduism, Islam, Judaism, Shinto, Taoism, Zoroastrianism, or a name of your own) with founder and follower beliefs; religions that spread city to city, faster with missionaries; faith-bought temples and festivals.
- **Ages:** historic moments earn era score; when the world enters a new era each nation goes into a Golden, Dark, Normal or Heroic Age, with dedications and Dark Age policies to choose.
- **Policy cards:** 25 military, economic and civic cards to slot into your government, unlocked by technology.
- **Random events:** earthquakes, floods, plague, gold rushes, bumper harvests, comets and more, plus choices such as rebels demanding tribute.
- **Opponents:** barbarians raiding from camps you can find and clear, tribal villages (with 16 kinds of reward, from gold and maps to new citizens, relics, rumours of distant lands and the occasional curse), and AI sea invasions with escorted fleets.
- **Great Works and tourism:** Great Writers, Artists and Musicians create named works for slots in libraries, cathedrals, amphitheatres, Theater Squares and wonders. Works, wonders and natural wonders bring tourism, which wins visitors in every nation you are at peace with; dominate them all for a culture victory.
- **Trade routes on the map:** routes follow a visible path, pave roads as caravans pass, carry technology between nations, and can be raided by enemies and barbarians.
- **Climate:** industry emits carbon; the world climbs through seven climate stages with droughts, rising seas that drown coastal lowlands, and more storms, floods and wildfires. Flood Barriers protect cities; the World Congress can pass a Climate Accord.
- **Victories:** conquest, the space race, cultural dominance, the United Nations, or score.
- **Districts:** Campus, Holy Site, Commercial Hub, Port, Industrial Zone, Theater Square and Encampment, placed on a city's tiles and earning more from what lies next to them.
- **Sound and music:** effects and slow generative music for each era, all synthesized in the browser (no audio files); settings under Menu.
- **Advisors and tutorial:** domestic, military, science and foreign advisors point out problems and chances each turn, with a button that takes you there; a 12-step tutorial guides a first game.
- **Difficulty:** seven levels, from Settler to Deity. Prince is even; below it rivals produce, research, grow and expand more slowly and fight less, above it they get the advantages.
- **Reports:** demographics, score history, wonders, top cities, a chronicle of events and an animated world replay (it keeps the fog of war until the game ends).
- **Finding your way:** a Units list with filters and upgrade-all (Shift A), Find a city (Ctrl F), map pins and notes (Shift P, Shift M), and renaming cities and units. Hover an enemy to see where it could move and strike next turn; hover a tile to see which city works it.
- **Map views:** overlays for yields, resources, borders, units at risk, city sites, pollution and warming, religion, loyalty, happiness and trade routes; a flat map view and grid lines; health bars, promotion pips and turns left on worker jobs.
- **Less busywork:** drag to reorder a city's queue, save queue templates and set a build in many cities at once; workers can lay a road to a chosen city, or work on their own without felling forests or changing what you built; caravans list every route they could open; a tech card shows what each discovery unlocks with Build buttons; Talks can suggest a deal the other leader would accept and keep a history between you; war asks for confirmation and lists what it will cost; the Chronicle filters by war, wonders, your cities or a nation; replays of foreign moves, animation speed and auto end turn are under Menu.
- **War and armies:** rival leaders plan their wars: they gather an army near your border (your scouts may warn you), declare when it is ready, march it together, soften the walls with siege and ranged units, then storm; threatened cities call in defenders and fleets bombard enemy ports. Two units of a type join into a corps (+30%), three into an army (+55%); troops deep in enemy land, far from their cities, run out of supply (an option before the game).
- **The race to victory:** Reports → Victory (Shift W) shows how close every nation is to each kind of win and what you still need, and you are warned when a rival gets close.
- **Leaders on screen:** in Talks, first contact and declarations of war the leader breathes, blinks and speaks, with the light and colour of their mood.
- **Help:** a move ruler shows the turn count along a unit's route; the Civilopedia has a search box; after the tutorial, short hints introduce religion, the World Congress, climate, loyalty, districts and other systems when they first matter. The Hall of Fame keeps a replay of your last five games.
- **The nuclear age:** once the Manhattan Project exists, nations with Rocketry and Uranium can build Nuclear Missiles, launched once at a target within 12 tiles, with a preview of what the strike would do; missiles deter attacks, and the World Congress can ban them. Carbon Capture plants can bring the climate back a stage, and Broadcast Towers spread culture.
- **Saves and safety:** download a game as a `.chron` file and load it again from the menu or the start screen (or drop the file on the page); six save slots and rolling autosaves. If something goes wrong, a notice offers one download with your save and an error report.
- **Accessibility:** colour-blind-friendly colours (nation colours, yields, and the loyalty and mood overlays), patterned borders, and a text and interface size setting (Menu).
- **War and peace:** wars are rarer (a nation starts at most one new war every 30 turns) but each has a goal; war weariness builds as units and cities are lost, and the side that is clearly winning sets the terms of peace: a city near its border, or gold every turn for 20 turns. You can demand terms from a beaten rival in Talks.
- **Leaders who speak up:** rivals complain when you settle close to them or mass troops on their border (and remember if you break a promise), warn you before they attack (a gift might change their minds), ask you to join their wars for pay, plead for help when losing, and send gifts to friends.
- **Defensive pacts and coalitions:** sign a pact for 30 turns and each side defends the other if attacked. When one nation pulls far ahead, others band together against it: no trade, mutual defence, and readier to go to war. You may be invited to join.
- **Seasons and weather:** snow and sea ice in winter, blossom in spring, dry grass in summer, red and gold woods in autumn (the south has the opposite season); rain, snow, sea storms with lightning, sandstorms and morning fog drift across the map. Both can be turned off in the Menu.
- **The strategic map:** zoom out past the whole map (or press F3) for a political map of borders, cities, armies and pins; much faster on huge worlds.
- **Harvests and the world market:** good and bad harvests on each landmass (Granaries and famine relief help); surplus luxuries sell on a world market whose prices rise when a luxury is scarce.
- **Free cities and named generals:** a city left in disorder too long declares itself a free city-state. Great Generals have names, ages and traits, and retire after a career.
- **Demilitarized borders:** peace terms between close neighbours keep the loser's armies away from the winner's cities for 20 turns; breaking that is cause for war.
- **The historians' verdict:** at the end of a game, a written history of your nation with a rating, next to the statistics and your story.
- **City projects:** when there is nothing worth building, a city can run Coinage, Research grants, a Festival (culture and calm) or Military drills (experience for its units).
- **Era newspaper:** each time you reach a new era a front page sums up the last one: its biggest stories, who rose and fell, and how your nation fared.
- **Rivals move in the background:** the map stays live while other nations take their turns, with the name of the nation moving shown.
- **Game pace:** Quick, Standard, Epic and Marathon stretch research, production, growth and improvements together with the length of the game.
- **First games:** a "Start a first game" button sets up an easy game to learn in, and each main screen explains itself the first time it opens. The end of the game shows statistics: graphs of score, population, technology, military, culture, cities and gold for every nation, and your best and hardest stretches.
- **More to build and lead:** crossbowmen, trebuchets, privateers, machine guns, anti-tank guns, drones, special forces and combat robots; a forge, workshop, printing house, opera house, rail station, zoo, stadium and data centre; national wonders (National College, Heroic Epic, Grand Temple, Ironworks, Treasury) that each nation may build once; and six more nations: the Dutch, Portuguese, Polish, Byzantines, Khmer and Celts (30 in all), each with a unique unit and building.
- **Wonders that change the map:** the Panama Canal digs a channel between seas, the Great Wall is drawn along your borders and keeps barbarians out, and Machu Picchu, built beside a mountain, makes mountains yield food and trade.
- **Leaders remember:** gifts, help in war, kept deals, broken pacts and promises, razed cities and nukes are remembered for many turns and shape their opinion of you.
- **Rival watch and wonder races:** Reports → Rival watch shows each rival's wonders under way, technology, army and closest victory. When a rival is about to beat you to a wonder, you are warned and can buy it, switch or keep building; the advisors also suggest wonders that suit you.
- **Queue planner:** every city's queue on one screen (Cities → Queue planner); drag items between cities or copy one city's queue to several.
- **Automation settings:** choose how automated Workers work (inside borders only, roads first, keep forests) and how explorers explore (stay near home, avoid danger, go for villages).
- **Undo:** undo up to 12 moves in a turn.
- **Saved setups:** save a game setup on the start screen and start it again with one click.
- **A living map:** street lamps, lit windows and ship lanterns at night, the Lighthouse beam, birds, whales and herds (can be turned off in the Menu), named seas, mountains, deserts and forests, and battlefields and burned cities that scar the land for a while.
- **Corps and armies:** two units of the same type on one tile join into a corps (Feudalism), and a third makes an army (Leadership). Corps and armies wear chevrons on the map, and the Units list can form every corps you can in one click.
- **Resources that run out:** worked iron, saltpetre, coal, oil, aluminium and uranium run out after a long time, with a warning first; prospectors then find new deposits elsewhere.
- **Spring floods:** rivers may flood the fields in spring for extra food, sometimes washing away farms (a Flood Barrier or the Hoover Dam prevents that).
- **Historic moments:** each nation has its own moment (the Dutch Golden Age, the Viking Age, Pax Romana and so on) that begins a golden age when reached.
- **Why rivals act:** every war, peace, pact and broken pact by a rival has its reasons recorded, shown in Rival watch and in any declaration of war on you. Rival watch also shows each leader's agendas, with the hidden one revealed once you have known them long enough.
- **A livelier World Congress:** see how each nation is expected to vote and pay delegations to vote with you; new resolutions for Freedom of the Seas, a Global Ceasefire and a World Relief Fund.
- **Trade traffic and suburbs:** caravans and merchant ships travel the trade routes, and houses spread onto the land around growing cities, changing with the era.
- **Watch a game:** a spectator mode where every nation is played by the computer, with speed control, a camera that follows the action, and the option to take over any nation.
- **Great Admirals:** won by fighting at sea; they strengthen and heal nearby ships and can raise a fleet or make a famous voyage.
- **Counter-offers:** when a leader turns down your offer in Talks, they say what they would accept instead, and you can take it with one click.
- **Find anything (Ctrl+F):** cities, your units, wonders, natural wonders, resources, regions and battles.
- **Control groups:** Shift+1 to 9 keeps the selected units as a group; Alt+1 to 9 or the group bar selects them again.
- **Clearer notifications:** larger messages with an icon for each kind, a timer bar that pauses while you hover, a close button, and a glow for bad news. Menu → Notifications chooses, for each kind, pop up, keep until clicked, or log only (counted on the Log button).
- **Sounds of the world:** surf on the coasts, wind over hills and open land, birdsong in forests, crickets at night and the bustle of cities, following the camera (Menu → Sound).
- **Leaders who age:** portraits grey over a long reign; an heir looks young again.
- **Famous battles:** long fights are named after the nearest city or region and marked on the map; click one to read about it.
- **Golden age celebrations:** banners and crowds in your cities, lanterns and fireworks at night.
- **Where the money goes:** hover over gold or research in the top bar for a breakdown by city, deals, trade and upkeep; in the city screen, hover over a building to see exactly what it would change.
- **Saved games browser:** every slot and autosave with a little map, the year, score, era and the latest news (Menu → Saved games, or on the start screen).
- **The web of nations:** Nations → a chart of every war, alliance, pact, trade link and vassal.
- **Templates for new cities:** a build-queue template can be set to start every new city, or new coastal or inland cities.
- **Weather that matters** (optional rule): storms at sea batter ships in open water, blizzards slow troops, with warnings a turn ahead.
- **Pirates** (optional rule): pirate coves send out ships that rob sea trade routes and raid the shore; take a cove for a rich reward.
- **More sounds of the world:** rain under the clouds and thunder in storms; an optional town crier reads the great news aloud in the manner of the age.
- **Great moments:** an animated scene when a capital falls and when a famous battle you fought in is named.
- **Scenarios:** The Rise of Rome, The Age of Discovery, The Silk Road, A World at War, The Age of Pyramids, The Mongol Storm, The Cold War and The Space Race, set on the real Earth with goals and a time limit.
- **Daily and weekly challenges:** the same world for everyone each day, and a longer one each week; your best score and rank are kept.
- **Map editor:** paint terrain, rivers and resources; place start positions (with a nation for each if you like), cities, city-states, barbarian camps and natural wonders; give the map a scenario of its own (goals, time limit, starting era); save, export and play your own worlds.
- **World events:** the Olympic Games, the Grand Tour, the great Expedition and the World's Fair come round every so often; pay to enter, and the nation that does best wins a prize (Event button at the top).
- **Land reclamation:** drain coastal marsh and shallows into polders (Economics) and plant new forests (Natural History).
- **Airlifts:** a unit in a city with an Airport can fly to any other of your cities with an Airport, one unit per airport per turn.
- **Rivals who heed the weather:** their ships run for port before a forecast storm. They defend city-states they are allied with, and hunt the barbarian camps that city-states ask to be rid of.
- **Turn digest:** what changed this turn (threats, things finished, growth, discoveries, rivals, the world) in a small panel at the side, as a window, or not at all (Menu).
- **Quick rival turns** (Menu): the map is redrawn only now and then while rivals move, so turns go much faster on big maps.
- **Calmer effects** (Menu → Accessibility): no lightning flashes or fireworks, and the great-moment scenes are still pictures. It is on by default if your system asks for less motion.
- **Nations of your own:** make a nation on the start screen: its name, leader (with headwear, colours and skin), city names, colour and city style, with an ability, unique unit and unique building borrowed from the nations of the game.
- **The space age:** after the Apollo Program, each nation can build Spy Satellites, Weather Satellites, a Moon Landing (the first to land starts a golden age, with an animated scene), Communication Satellites, an Orbital Telescope and a Space Station.
- **National parks:** workers set aside unspoiled land for culture and content citizens; nothing can be built there afterwards.
- **A rival's view of you:** in the Talk screen, leaders say in their own words what they think of you and what would change their mind.
- **Ambassadors' letters:** rivals write now and then about what you did lately, warmly or coldly as they feel about you.
- **City nicknames:** the City of Scholars, the Iron Port, the Eternal City and other titles go to the city in the world that earns each.
- **Alternative leaders:** sixteen nations can be led by a second leader (Julius Caesar, Victoria, Peter the Great, Saladin...) with a trait, agenda and portrait of their own.
- **City paths** (option): at size 10 a city becomes a university town, port, holy city, fortress, market or industrial town, and its skyline shows it.
- **Trade goods and fashions:** trade routes carry named goods; foreign goods you lack come into fashion and count as luxuries.
- **Fords and bridges** (option): rivers take all of a land unit's moves except at fords, roads and bridges.
- **Wonders being built now:** Reports → Wonders lists the wonders under way in the nations you know, with rough progress.
- **Peace conferences:** several wars can be ended at once, with cities going back by the terms.
- **Achievements for the newest nations:** one each for the Maya, Carthaginians, Vietnamese, Polynesians, Swahili, Hungarians, Swedes, Mapuche, Hittites, Venetians, Kush and Brazilians.
- **Sailing round the world:** a race for the first ship to pass through every slice of longitude and come home.
- **Memorials:** great figures who die or are spent get a statue in their home city, and a little culture.
- **Obituaries and declarations of war:** a newspaper notice when a nation falls; a rival's declaration of war is kept, with its reasons, among its letters.
- **Seven ways to win:** besides conquest, space, culture, the United Nations and score, a **religious victory** (your faith is followed in most of the cities of every other nation, from halfway through the game) and an **economic victory** (from the Industrial era, earn half of all the world's gold for 20 turns in a row). Each can be switched off in Advanced setup; Reports → Victory shows the race.
- **Summits:** friendly leaders meet now and then and agree a research pact, a joint war or protection for a city-state. A friend may invite you and let you choose.
- **Partisans and settling barbarians (game options):** when a city falls in war, fighters rise around it for its old owner; and an old barbarian camp far from any city may found a city and become a city-state. Both are on by default and can be turned off in Advanced setup.
- **Leaders with a story:** every leader has a small personal trait of their own; great people are born with real names from their nation's tradition (a Greek Great Scientist may be Archimedes); and the Nations screen (♛) shows each nation's line of rulers.
- **The world in numbers:** at the end of a game, a page of records: the largest city ever, the richest treasury, the bloodiest war, the longest alliance, the greatest builders and more.
- **Practice battles:** in the Challenges window, short 20-turn battles to learn how fighting works: take a walled city, hold a river line with its fords, or storm a fortified beach.
- **Names on the map:** the first nation to settle a continent names it in its own tradition (Hesperia, Jambudvipa, Sheba, Hy-Brasil...), and the first to settle a sea's shore often renames it after itself. Zoomed far out, the map reads like an atlas: continents and seas.
- **Photo mode** (Menu): hide the interface, choose the light and the season, and save a picture.
- **Historic city names:** Byzantium becomes Constantinople and then Istanbul, Edo becomes Tokyo, and others.
- **Non-aggression pacts:** a 30-turn promise not to attack; breaking it costs the trust of the world.
- **Secret missiles:** missiles built while the Non-Proliferation treaty holds can be found out by spies, and the builder is condemned.
- **Resorts:** beach and ski resorts give trade and tourism.
- **Leader epithets:** rulers earn a title for their reign: the Great, the Cruel, the Builder, the Wise, the Bold or the Peaceful.
- **Names of nations on the map:** the Kingdom of England becomes the Commonwealth of England when the government changes.
- **Moving the capital:** build a New Palace elsewhere.
- **Lending great works** to other nations' museums for a fee, and **sister cities** abroad.
- **Sieges:** surround a city to cut its trade and starve it; a city that holds out is remembered.
- **Rationing:** a war economy for more production, at the cost of food, luxury and patience.
- **Museum ships, shipwrecks and salvage:** retire veteran warships as museums; salvage wrecks for gold and treasures.
- **Notable citizens** of big cities, **double agents** turned from caught spies, and a **flag and motto designer**.
- **Time capsules,** opened 100 turns later with a look back at the world, and a **Moon base** after the Moon landing.
- **Great firsts:** be the first nation to sail around the world, reach either pole, climb the highest peak or fly, for culture, fame and a flag on the map.
- **Peace terms of your choosing:** a war score from battles and cities won, spent on terms: a city, reparations, gold a turn, a border zone or an end to the enemy's alliances.
- **Occupation and puppets:** conquered cities are occupied until they settle, or can be run as puppet states and annexed later.
- **Trade fairs, victory parades, Botanic Gardens and Obelisks:**
  - Fairs bring gold from every foreign trade route.
  - Triumphs after great victories raise monuments on the map.
  - Botanic Gardens reward cities that work many kinds of resource.
  - Obelisks grow in standing as they age.
- **Strange worlds:** nine scenarios with a twist:
  - The Falling Star: an asteroid the world must turn aside.
  - The Dead Walk: the dead rise from barrows.
  - The Age of Myth: patron gods and monsters.
  - The Last Invention: an artificial mind that can break free.
  - The Long Winter: an ice age comes and goes.
  - Empires of Glass: empires shatter when their capital falls.
  - The Sleeping Giant: a supervolcano erupts.
  - The War of the Worlds: an alien invasion.
  - The Red Planet: colonise and terraform Mars.
- **More of everything:** slingers, horse archers, longbowmen, men-at-arms, siege towers, mortars, anti-air guns, rocket artillery, biplanes, jet bombers, hover tanks, laser artillery and drone swarms; medics, military engineers, supply wagons and observation balloons; four more governments (Chiefdom, Theocracy, Merchant Republic, Autocracy) and 15 more policies (40 in all); more pantheons and beliefs; and solar farms, quantum labs, seed vaults and arcologies.
- **Resources:** 21 luxuries (Ivory, Incense, Dyes, Cotton, Tea, Coffee, Sugar, Cocoa, Marble, Silver, Jade, Tobacco and Amber join the originals), each with its own monopoly bonus; more food and production resources (Rice, Maize, Cattle, Sheep, Deer, Stone, Copper, Bananas); and Rubber, which Mechanized Infantry need. Each is drawn in code. Luxuries make citizens content with diminishing returns after the first four, so happiness stays in balance.
- **The sea:** fish, whales, crabs, kelp and offshore oil everywhere; turtles, pearls and coral in warm waters; salmon and amber in cold ones. A Work Boat builds fishing boats on a sea resource for extra food, shields or trade.
- **Cities that fire back:** a walled city fires once a turn at an enemy next to it. Castles, Star Forts and Defence Grids follow City Walls, each firing harder and further; a Star Fort also stops siege weapons from slipping past the walls.
- **Real great works:** named great people create their real works, such as The Iliad, the Mona Lisa or the Mass in B minor; archaeological finds are named after the place they came from.
- **District icons:** each district has its own drawn icon (a book for the Campus, a mask for the Theater Square, a cog for the Industrial Zone and so on) on the map, the zoomed-out map, the district site picker and the city screen.
- **Tech boosts:** over fifty deeds that inspire your scholars, such as owning a mine (Bronze Working), meeting a city-state (Writing) or building a world wonder (Architecture). Each takes 40% off its technology, and the tech tree shows which you have.
- **Pillaging:** in wartime, units wreck enemy farms, mines and roads for gold and to heal; ships can wreck fishing boats. Workers repair a pillaged improvement in a third of the time.
- **Trading maps:** swap or sell world maps in Talks, with the number of new tiles shown for each side.
- **More espionage:** assassinate a great person before it is used, steal a great work from a museum, or stage a coup in a city-state to become its ally.
- **Upgrade all:** upgrade every unit of one type standing in your cities in one click, with the total cost shown.
- **Cities show what they have built:** a Castle keep, the bastions of a Star Fort, a Defence Grid radar and a Harbour pier with a ship appear on the map. Snow in winter no longer hides farms and mines.
- **A census each era:** your people, largest cities, how your people live, their faiths, and your place among the nations, with the change since the last census (Reports → Census).
- **Museum themes:** three works from one era, or by one nation, in a city make a themed collection for extra culture and tourism.
- **The World Games:** every 40 turns a nation hosts the games; hosting brings culture and tourism, medals bring culture and admiration (a game option).
- **Wonders going up:** scaffolding and a crane rise beside a city building a wonder, so rivals' projects can be seen on the map.
- **The night sky:** with day and night on, auroras ripple over the far north and south, and moonlight glints on the sea.
- **The turn report on demand:** Shift O opens this turn's report any time, and news of rivals and the world can take you to where it happened.
- **More of everything:**
  - Seven new techs: Archery, Optics, Rifling, Ballistics (siege guns reach 2 tiles), Telegraph, Vaccines (no more plague) and Radar.
  - Four new governments: Communism, Fascism, Technocracy and Federation.
  - Six new policies: Censorship, Welfare State, Secret Police, Tariffs, Rationing and Autarky.
  - Six new buildings: Hospital, Police Station, Windmill, Watermill, Caravanserai and Subway.
  - Eight new wonders: the Leaning Tower of Pisa, Mont-Saint-Michel, the Great Mosque of Djenné, the Suez Canal, the Golden Gate Bridge, the Three Gorges Dam, the Hubble Space Telescope and the Burj Khalifa.
  - Four new units: the Zeppelin, the Spy Plane, the Hovercraft (crosses coastal water) and the Giant Robot.
- **Skylines:** cities rise with their size and era: the landmark of each age over a city of 12, towers and arcologies in a modern metropolis, and lit windows at night.
- **First contact (a game option, off unless ticked):** late in the game a ship from another world lands. Its crew may trade knowledge for gold, demand tribute and raid those who refuse, or invade, which ends every war between nations until the ship falls. Whoever brings it down learns from the wreck.
- **Impassable mountains (a game option):** only workers climb mountains, and no road crosses them; every range that splits a landmass keeps a pass, and from Explosives workers can bore tunnels through.
- **The battle card:** point at an enemy to see the chance to win in big coloured figures, both sides' strength and health after the fight, and every bonus and penalty; the odds also show above the target on the map.
- **National anthems:** each nation has its own tune, made up from its name in its culture's scale; heard on meeting, in golden ages, at great deeds and at victory, and slowly when a nation falls.
- **History as a video:** save the world replay as a video file (WebM, or MP4 where the browser only records that).
- **Hotseat:** two to four players take turns on one computer. Choose the number of players and their nations on the start screen; a screen hides the map between turns, and each player sees only their own map and news.
- **Advanced setup:** starting era, game length, barbarians, villages, natural wonders, random events, number of city-states, AI temperament, sea level, climate, rainfall, world age, start distance (close, normal, far or isolated), distance between all nations (5 to 24 tiles), optional rules, victory conditions and map seed.

## Code layout

| File | Purpose |
|---|---|
| `js/rules.js` | All game data: terrain, resources, technologies, units, buildings, wonders, nations, governments. Rebalance here. |
| `js/earth.js` | The Earth maps (generated by `tools/build_earth.py`). |
| `js/engine.js` | Game logic with no DOM: map generation, cities, combat, research, diplomacy, culture, victory, save/load. Built from `src/engine/`. |
| `js/ai.js` | Computer opponents. Built from `src/ai/`. |
| `js/render.js` | Isometric map renderer (Freeciv atlas plus hand-drawn fallback art), portraits and minimap. Built from `src/render/`. |
| `js/audio.js` | Sound effects and generative music with the Web Audio API. |
| `js/wonders.js` | Wonder pictures (drawn in code) and their quotations. |
| `js/legacy.js` | Hall of Fame, achievements and the end-of-game story. |
| `js/advisor.js` | Advisors (advice from the game state) and the tutorial steps. |
| `js/ui.js` | Screens, input, dialogs, reports, Civilopedia and saves. Built from `src/ui/`. |
| `src/` | The four large scripts above, split into one file per topic (see below). |
| `tests/` | Rules tests and short whole-game simulations (`node tests/run.js`). |
| `art/` | The Freeciv Amplio2 sprite atlas (`amplio2.png` and `amplio2.json`), credits and licence. |
| `tools/` | `build.js` joins the parts in `src/`; Python scripts rebuild the atlas and the Earth data from a Freeciv source checkout. |

### Editing the engine, AI, renderer or interface

`js/engine.js`, `js/ai.js`, `js/render.js` and `js/ui.js` are each built from the parts in `src/<name>/`, one file per topic (for example `src/engine/14-city-states.js` or `src/ui/10-modals-city-screen.js`). The parts are joined in file-name order and share one scope, so a function in one part can call a function in any other. Edit the parts, never the joined files, then join them and run the tests (Node.js only, no packages):

```
node tools/build.js      # join src/*/ into js/*.js
node tests/run.js        # rules tests and short simulated games (about 10 seconds)
npm test                 # both, and fails if a joined file is out of date
```

The joined files are kept in the repository, so the game still runs straight from the folder. To add a topic, add a part with a number that puts it in the right place; a part's code runs in order, so keep `00-head.js` first and `99-exports.js` (or the last part) last. `node tests/run.js borders` runs only the test files whose names contain "borders". GitHub runs `npm test` on every pull request and every push to `main` (`.github/workflows/test.yml`).

### Nightly health check

`node tools/health.js` plays whole games with only computer leaders and reports anything that looks wrong. It fails on a crash, broken game state (a unit off the map, NaN gold, two cities on one tile) or a game that never ends, and warns about collapses, stalls and victory types that no game came close to. Options: `--games 4 --size small --pace 300 --rivals 6 --seed 1`; each game's seed is in the report, so a problem can be replayed exactly. GitHub runs it every night on small and standard maps (`.github/workflows/nightly.yml`, which can also be started by hand from the Actions tab) and puts the report on the run's summary page.

Balance and speed: wonders grow 6% dearer for each one a nation holds beyond three (runaway wonder hoarding was the clearest imbalance in a batch of all-AI games), and turns on the largest maps are about 15% faster than before.

`node tools/difficulty.js` checks that each difficulty level is harder than the one below: an AI-played "human" plays games at every level and the report lists its rank and wonders. The nightly run includes it. Options: `--games 2 --turns 220 --levels settler,prince,deity`.

### App icons and offline cache

`python3 tools/make-icons.py` draws the app icons in `icons/`. `sw.js` keeps the game's files for offline play; its version is stamped by `node tools/build.js`, so rebuild after changing any file it caches, and add new files to its `FILES` list (a test checks that every script is listed).

## Mods

A mod changes the game's numbers and text (unit strength and cost, buildings, technologies, research speed, climate and more) without touching the code. It is a JSON object merged into the rules before the game starts: name only what you change.

```json
{
  "name": "Faster ancient age",
  "UNITS": { "warrior": { "cost": 8 }, "settlers": { "cost": 24 } },
  "BUILDINGS": { "temple": { "calm": 3 } },
  "TECHS": { "bronze": { "name": "Bronze Casting" } },
  "TECH_COST": { "base": 12, "per": 8 }
}
```

In the game, Menu → Rules and mods downloads every editable value as `chronicle-rules.json` to start from, and loads a mod file back (kept in the browser, applied on the next load). To ship a mod with your own copy of the game, call `applyChronicleMod({ ... })` in `mods/mod.js`. Games played with a mod are marked in the Hall of Fame. `js/mod-loader.js` explains how parts are merged.

### Rebuilding generated files

Both tools read from a checkout of https://github.com/freeciv/freeciv. You need the `data/` folder, including `data/scenarios` for the Earth maps.

```
python3 tools/build_art.py   path/to/freeciv/data art
python3 tools/build_earth.py path/to/freeciv/data/scenarios js/earth.js
```

`build_art.py` reads the unit `art` names and nation `flag` names from `js/rules.js`, so new units and nations pick up their sprites automatically.

## Licence and credits

Chronicle of Nations is free software under the GNU General Public License, version 2 or later (see `LICENSE`).

- **Artwork:** the map, unit, city and improvement graphics are the Amplio2 tileset from [Freeciv](https://www.freeciv.org/), and the nation flags come from Freeciv as well. Both are used under the GPL v2.
- **Earth maps:** converted from Freeciv's `earth-small` and `earth-large` scenarios, also under the GPL v2.

The full artist list is in `art/CREDITS.txt`.
