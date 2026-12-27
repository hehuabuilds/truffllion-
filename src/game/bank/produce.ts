import { defineQuestion } from "./types";

export const produce = [
  defineQuestion("root-veg", "Name a root vegetable or tuber.", "Carrot", `
1 Carrot/White carrot; Potato/Red potato/New potato/Russet potato/Maris piper/King edward/Purple potato/Yukon gold/White potato/Jersey royal/Fingerling potato; Beetroot/Beet/Golden beetroot; Turnip; Parsnip; Radish/Pickled radish/Red radish; Sweet potato; Onion/Red onion/Spring onion/Scallion/White onion/Sweet onion
2 Garlic; Ginger; Yam; Swede/Rutabaga/Neep; Taro/Eddo/Dasheen/Arbi/Keladi; Cassava/Yuca/Manioc/Tapioca/Tapioca root/Ubi kayu/Yuca root; Daikon/Mooli/White radish; Horseradish; Turmeric; Shallot
3 Salsify/Oyster plant; Burdock/Gobo; Galangal; Water chestnut; Konjac/Konnyaku; Ube/Purple yam; Arrowroot; Malanga/Yautia; Oca; Black radish; Parsley root/Hamburg parsley; Purple carrot; Fingerroot/Krachai
4 Scorzonera/Black salsify; Mashua; Ulluco/Olluco; Yacon; Chinese artichoke/Crosne/Crosnes; Skirret; Nagaimo/Mountain yam/Yamaimo/Chinese yam/Huai shan; Maca; Tiger nut/Chufa; Arracacha; Ensete
5 Chervil root/Turnip-rooted chervil; Pignut; Camas; Ahipa; Mauka; Earthnut pea; Groundnut/Apios/Hopniss; Achira/Canna; Tuberous pea
2 Purple sweet potato
3 Celeriac/Celery root; Jerusalem artichoke/Sunchoke; Jicama/Yam bean; Lotus root/Renkon/Lotus; Kohlrabi; Wasabi; Fennel; Ginseng; Eddoe/Small taro; Japanese sweet potato/Satsumaimo; Okinawan sweet potato; Watermelon radish; Korean radish/Mu; Green radish
4 Elephant foot yam/Suran; Lesser yam/Tugi; Lily bulb; Lesser galangal/Kencur; Temulawak; Angelica root; Bellflower root/Doraji
5 Deodeok; Codonopsis/Dang shen
3 Sugar beet
4 Chicory root/Chicory; Licorice; Dandelion root; Arrowhead
`),
  defineQuestion("legume", "Name a bean, pea or lentil.", "Chickpea", `
1 Chickpea/Garbanzo/Chana; Kidney bean/Red kidney bean; Black bean/Turtle bean/Mexican black bean; Lentil/Lentils/Dal; Soybean/Soya bean/Edamame/Soy; Green bean/French bean/String bean/Snap bean/Haricot vert; Pea/Garden pea/Green pea/Mushy peas/Petit pois/Sweet pea; Baked beans/Navy bean/Haricot/Haricot bean; Peanut/Groundnut
2 Pinto bean; Broad bean/Fava bean/Fava; Butter bean/Lima bean; Black-eyed pea/Black eyed bean/Cowpea; Cannellini/Cannellini bean/White kidney bean; Mung bean/Moong/Moong dal; Split pea/Yellow pea; Red lentil/Masoor/Orange lentil; Green lentil; Sugar snap pea/Snap pea; Snow pea/Mangetout; Brown lentil; White bean
3 Flageolet; Lupin/Lupini; Gigante bean/Gigantes; Tepary bean; Wax bean; Winged bean/Four-angled bean; Moth bean/Matki; Hyacinth bean/Lablab; Horse gram; Kala chana/Black chickpea; Marrowfat pea; Romano bean; Mayocoba/Peruano/Canary bean; Fenugreek; Tamarind; Carob
4 Bambara groundnut/Bambara bean/Bambara nut; Petai/Stink bean/Sator bean; Rice bean; Velvet bean; Carlin pea/Maple pea; Tarbais/Tarbais bean; Jacob's cattle; Eye of the goat; Rattlesnake bean; Jack bean; Sword bean; Appaloosa bean; Anasazi bean; Good mother stallard; Cicerchia/Grass pea; Asparagus pea; Coco de Paimpol; Judion/Judiones
5 Tarwi/Chocho; Marama bean; African yam bean; Tongue of fire; Yin yang bean/Calypso bean/Orca bean; Zolfino; Ayocote; Black valentine; Bitter vetch; Ervil
2 Chana dal; Toor dal
3 Adzuki/Aduki/Red bean; Runner bean/Scarlet runner bean; Borlotti/Cranberry bean; Puy lentil/French lentil; Beluga lentil/Black lentil; Black gram/Urad; Pigeon pea/Toor/Gungo pea; Great Northern bean; Yardlong bean/Snake bean/Long bean/Kacang panjang; Yellow split pea; Urad dal; Black soybean/Kuromame; Jengkol; Cluster bean/Guar; Masoor dal; Black turtle bean
5 Nitta; Zombi pea; African locust bean; Yeheb nut
2 Coffee bean; Yellow lentil; Winged pea; Castor bean
3 Cocoa bean/Cacao bean; Vanilla bean; Bean sprout
4 Alfalfa; Dwarf bean; Tonka bean
5 Rosecoco
`),
  defineQuestion("nut-seed", "Name an edible nut or seed.", "Almond", `
1 Almond/Sweet almond; Peanut/Honey roasted peanuts; Cashew; Walnut; Pistachio; Hazelnut/Filbert/Cobnut; Pecan; Sunflower seed
2 Macadamia/Macadamia nut; Brazil nut; Chestnut; Pine nut/Pignoli; Pumpkin seed/Pepita; Sesame seed/Sesame/White sesame seed; Coconut; Chia seed/Chia; Flaxseed/Linseed/Flax; Poppy seed; Quinoa; Mustard seed; Fennel seed; Coffee bean; Cumin seed
3 Kola nut/Cola nut; Beechnut; Areca nut/Betel nut; Perilla seed; Basil seed; Melon seed/Egusi/Kuaci; Pili nut; Butternut; Black walnut; Breadnut; Water caltrop; Amaranth; Safflower seed; Apricot kernel/Chinese almond; Jackfruit seed; Celery seed; Psyllium
4 Baru nut; Sacha inchi/Inca peanut; Mongongo; Chilgoza; Bunya nut; Pinyon; Heartnut; Marcona almond; Ogbono; Shagbark hickory; Chironji/Charoli; Fox nut/Makhana; Annatto seed; Paradise nut/Sapucaia
5 Marula nut; Gabon nut; Yellowhorn; Mahleb; Karuka/Pandanus nut; Okari nut; Galip/Ngali; Chinquapin; Monkey puzzle/Araucaria nut/Pinhao; Wattleseed; Jicaro
2 Black sesame/Black sesame seed
3 Hemp seed/Hemp heart; Watermelon seed; Cacao bean/Cocoa bean; Lotus seed/Lotus nut; Tiger nut; Hickory; Candlenut/Kukui; Nigella seed; Caraway seed; Ginkgo/Ginkgo nut; Acorn; Coriander seed; Buah keluak/Keluak/Kluwak; Melinjo; Ajwain
4 Durian seed; Cempedak seed; Kenari nut; Malva nut/Pang da hai; Torreya nut; Horse chestnut; Barukas; Tahitian chestnut; Argan
5 Galip nut; Marking nut; Talisay/Tropical almond; Pequi
2 Pomegranate seed/Pomegranate; Corn kernel/Corn
3 Papaya seed; Grape seed; Cardamom seed/Cardamom; Dill seed; Anise seed/Aniseed; Fenugreek seed; Mixed nuts/Trail mix; Soy nut/Soya bean/Soybean; Chilli seed; Rapeseed/Canola seed; Buckwheat; Nutmeg; Star anise
4 Vanilla seed; Cotton seed; Teff; Moringa seed; Tamarind seed; Mango seed; Corn nut
`),
  defineQuestion("citrus", "Name a citrus fruit.", "Orange", `
1 Orange/Sweet orange/Chinese orange/Juicing orange/Green orange/Honey orange; Lemon/Green lemon; Lime/Limau; Grapefruit/White grapefruit; Clementine; Tangerine; Mandarin/Mandarin orange
2 Satsuma; Pomelo/Pummelo/Jeruk bali/Shaddock; Blood orange; Kumquat; Yuzu; Key lime; Navel orange; Kaffir lime/Makrut lime/Limau purut; Valencia orange
3 Dekopon/Sumo/Sumo citrus; Sudachi; Kabosu; Pink grapefruit/Ruby grapefruit/Red grapefruit/Star ruby; Limequat; Rangpur; Etrog; Oroblanco/Sweetie; Tangor; Ponkan; Murcott/Honey tangerine/Honey mandarin; Mikan; Hassaku; Hyuganatsu; Limetta/Sweet lime/Mosambi; Lemonade fruit; Kinnow; Temple orange; Trifoliate orange; Orangequat; Eureka lemon; Lisbon lemon
4 Shikuwasa; Natsumikan/Amanatsu; Iyokan; Citrange; Dalandan; Desert lime; Femminello; Kiyomi; Nanfengmiju; Melogold; Citrangequat; Jaffa/Shamouti/Jaffa orange; Setoka; Chinotto; Jeruk limau; Daidai; Page mandarin; Hallabong/Jeju mandarin; Buntan; Sanbokan
5 Ichang papeda; Biasong; Samuyao; Kawachi bankan; Karna; Gajanimma; Mangshanyegan; Micrantha; Volkamer lemon; Tachibana; Yukou; Papeda
3 Bergamot; Seville orange/Bitter orange/Sour orange; Meyer lemon; Tangelo; Citron; Finger lime/Australian finger lime; Ugli fruit/Ugli; Buddha's hand/Bushukan; Minneola/Honeybell; Persian lime; Cara cara; Calamansi/Calamondin/Limau kasturi; Honey pomelo; Lumia; Nagpur orange
4 Dayap; Banpeiyu; Gondhoraj lime/Gondhoraj; Cheonhyehyang; Harumi; Kanpei; Kishu mandarin; Nanfeng tangerine
5 Jabara; Hebesu; Natsudaidai; Batangas mandarin; Hwanggeumhyang; Redhyang; Som sa; Kaji nemu
2 Easy peeler; Tangarine
3 Halo/Cutie; Amalfi lemon; Sicilian lemon
4 Sweet lemon; Nadorcott; Pink lemon
5 Blood lime; Rough lemon
`),
  defineQuestion("berry", "Name something called a berry that you can eat.", "Strawberry", `
1 Strawberry; Raspberry; Blueberry; Blackberry; Cranberry
2 Gooseberry; Goji berry/Wolfberry/Goji; Acai berry/Açaí; Mulberry; Elderberry; Juniper berry/Juniper; Blackcurrant; Redcurrant/Currant
3 Marionberry; Salmonberry; Thimbleberry; Miracle berry; Honeyberry/Haskap; Barberry; Crowberry; Hackberry; Bearberry; Youngberry; Olallieberry; White currant; Jostaberry; Rowanberry/Rowan berry; Silverberry; Schisandra/Five flavour berry/Omija; Maqui berry/Maqui; Chilean guava/Murta; Wild strawberry; Hawthorn berry/Hawthorn; Buffaloberry; Strawberry tree fruit/Arbutus; Pineberry; Pepperberry
4 Goumi/Goumi berry; Farkleberry; Bunchberry; Nannyberry; Tummelberry; Partridgeberry; Myrtle berry; Riberry; Worcesterberry; Akala; Checkerberry/Teaberry/Wintergreen berry; Oregon grape; Phalsa berry; Lillypilly; Calafate berry/Calafate; Dangleberry; Deerberry; Midyim berry/Midgen berry; Sugarberry
5 Arctic raspberry/Nagoonberry; Sunberry; Silvanberry; Hildaberry; Veitchberry; Stone bramble/Stone berry; Muntries; Nessberry
3 Boysenberry; Bilberry/Whortleberry; Huckleberry; Loganberry; Lingonberry/Cowberry; Cloudberry; Dewberry; Bayberry/Yangmei/Waxberry/Chinese bayberry/Yumberry/Yamamomo; Sea buckthorn/Sea berry; Tayberry; Serviceberry/Juneberry/Saskatoon berry/Saskatoon; Wineberry; Black raspberry; Chokeberry/Aronia/Aronia berry; Golden berry/Cape gooseberry/Physalis; Amla/Indian gooseberry; Jamun; Phalsa; Korean raspberry/Bokbunja
4 Bignay; Karonda; Sapinit; Ber/Indian jujube
5 Kafal; Hisalu
2 Inca berry; Tangleberry; Chuckleberry
3 Sloe; Golden raspberry
4 White strawberry; Kiwi berry; Coffee berry/Coffee cherry
5 Boxberry; Soapberry
`),
  defineQuestion("leafy-green", "Name a leafy green vegetable.", "Spinach", `
1 Spinach/Saag; Kale/Curly kale/Red kale; Lettuce/Iceberg/Iceberg lettuce/Romaine/Cos/Yau mak choy/You mai cai/Red lettuce/Green leaf lettuce; Cabbage/Red cabbage/White cabbage/Green cabbage; Rocket/Arugula; Bok choy/Pak choi/Pak choy
2 Swiss chard/Chard/Rainbow chard/Silverbeet; Watercress; Collard greens/Collards; Napa cabbage/Chinese cabbage/Chinese leaf/Wombok; Brussels sprouts/Brussel sprout; Red leaf lettuce/Lollo rosso; Vine leaves/Grape leaves; Dandelion greens/Dandelion; Endive/Belgian endive/Chicory; Radicchio; Mustard greens; Butterhead/Butter lettuce/Bibb lettuce/Little gem/Bibb/Gem lettuce/Boston lettuce; Savoy cabbage; Choy sum/Yu choy/Chye sim/Cai xin; Parsley
3 Amaranth/Callaloo/Red spinach/Bayam/Chinese spinach; Komatsuna; Purslane; Nettle/Stinging nettle; Malabar spinach/Alugbati; Sweet potato leaves; Rapini/Broccoli rabe/Cime di rapa; Pea shoots/Dou miao; Celtuce/Wosun/A-choy; Chrysanthemum greens/Shungiku/Tong ho/Garland chrysanthemum; New Zealand spinach; Cress; Mibuna; Samphire; Taro leaves; Moringa/Malunggay/Drumstick leaves; Fenugreek leaves/Methi; Puntarelle; Cassava leaves; Ramps/Wild garlic; Molokhia/Jute leaves/Saluyot; Chaya; Oak leaf lettuce; Radish greens
4 Kai choi/Gai choy; Fat hen/Lamb's quarters; Agretti/Monk's beard; Good King Henry; Orache; Chickweed; Fiddlehead/Pucuk paku/Paku; Miner's lettuce/Claytonia; Sea kale; Treviso/Tardivo; Bitterleaf; Water celery/Minari/Water dropwort; Sculpit; Saltbush; Quelites/Quelite; Ice plant; Chipilin; Land cress; Sayur manis/Katuk/Mani cai/Sweet leaf; Pumpkin leaves/Ugu; Huauzontle; Taioba; Nopales
5 Gynura; Fluted pumpkin; Ulam raja; Pennywort/Gotu kola; Minutina/Buck's horn plantain; Black nightshade/Managu; Spider plant/Cleome; Celosia; Scurvy grass
2 Perilla leaf/Kkaennip; Nai bai/Milk cabbage; Baby bok choy/Xiao bai cai
3 Escarole; Frisée/Curly endive; Turnip greens; Cavolo nero/Tuscan kale/Lacinato kale/Black kale/Dinosaur kale; Kai lan/Gai lan/Chinese broccoli; Spring greens; Sorrel; Lamb's lettuce/Mache/Corn salad; Mizuna; Tatsoi; Beet greens/Beetroot leaves; Water spinach/Kangkung/Morning glory/Ong choy/Kangkong; Garlic chives/Ku chai; Betel leaf; Curry leaves
4 Daun kesum/Laksa leaf/Rau ram; Water mimosa; Gongura/Roselle leaves; Bathua; Papaya leaves; Cha-om/Acacia leaf; Fish mint/Houttuynia; Chamnamul; Gondre; Takana; Nozawana; Wild pepper leaf/La lot/Cha plu; Shepherd's purse; Daylily shoots; Ampalaya leaves; Hiroshimana
5 Chwinamul; Naengi; Dureup; Rau dang; Pak wan; Neem leaves; Sessile joyweed/Mukunuwenna; Ashitaba; Tsuruna; Sembung
2 Basil; Coriander/Cilantro; Mint
3 Microgreens; Mixed leaves/Baby leaf/Mesclun; Oak leaf; Sweetheart cabbage/Hispi/Pointed cabbage; Dill
4 Lollo bionda; Shiso; Fenugreek; Cauliflower leaves; Alfalfa
5 Chayote shoots
`),
  defineQuestion("fish", "Name a fish that people eat.", "Salmon", `
1 Salmon/Smoked salmon/Atlantic salmon; Tuna; Cod; Haddock; Trout/Rainbow trout; Sea bass/Seabass/Branzino; Mackerel; Sardine/Sardines/Pilchard
2 Anchovy/Anchovies/Ikan bilis; Halibut; Tilapia; Herring/Kipper; Catfish; Eel/Unagi; Snapper/Red snapper; Swordfish; Sole/Dover sole; Carp; Plaice; Lemon sole; Sea bream/Bream; Mahi mahi/Dorado/Dolphinfish; Pollock/Pollack; Flounder; Barramundi/Siakap; Grouper/Lapu-lapu/Garoupa/Kerapu; Perch; Bluefin tuna; Yellowfin tuna/Ahi; Yellowtail/Hamachi/Buri; Kingfish/Surmai; Bass; Shark/Hammerhead
3 Brill; Orange roughy; Gurnard; Chilean sea bass/Patagonian toothfish/Toothfish; Amberjack; Wahoo/Ono; Walleye/Zander; Ling; Smelt; Garfish; Bluefish; Hilsa/Ilish; Snakehead/Toman; Bonito; Barracuda; Marlin; Opah/Moonfish; Dogfish; Croaker; Shad; Escolar; Dace; Pompano; Tilefish; Whitefish; Lingcod; Tench; Weever; Threadfin/Ikan kurau; Drum/Redfish/Red drum; Saury/Sanma; Porgy; Sheepshead; Wolffish; Horse mackerel/Aji; Cobia; Conger eel/Anago; Capelin; Megrim; Wrasse; Triggerfish; Parrotfish; Albacore; Lamprey; Burbot; Tarpon; Blackfish; Coho; Sockeye; Giant trevally; Scad; Lionfish; Bombay duck
4 Dab; Rohu; Hoki; Arapaima/Pirarucu; Grenadier; Lumpfish; Cusk/Tusk; Tambaqui; Pacu; Paddlefish; Witch flounder/Witch; Kanpachi/Greater amberjack; Tautog; Elver; Sculpin; Crappie; Vendace; Pearlspot/Karimeen; Vimba; Mooneye; Nile perch; Seer fish; Stockfish; Scup; Frostfish; Scabbardfish/Espada; Piranha; Hapuku; Ayu/Sweetfish; Blue cod; Shishamo; Kinki; Peacock bass; Humphead wrasse; Surubim; Grayling
5 Omul; Garpike; Hagfish; Bowfin; Noodlefish; Eulachon/Candlefish; Tarakihi; Kob; Snoek; Muksun; Inconnu/Sheefish; Trahira; Surmullet; Lungfish; Goosefish; Kahawai; Mandarin fish; Greenling/Ainame; Gar
3 Monkfish; Turbot; Hake; Pike; Skate; Mullet/Grey mullet/Red mullet; Sturgeon; Black cod/Sablefish/Silver cod; Coley/Saithe; Pomfret; Milkfish/Bangus; Sprat; John Dory/Dory; Char/Arctic char; Basa/Pangasius/Patin/River cobbler/Swai; Skipjack; Pufferfish/Fugu; Stingray/Ray; Whitebait; Rockfish; Whiting; Indian mackerel/Ikan kembung; Yellow croaker; Galunggong/Round scad; Grass carp; Ribbonfish/Beltfish/Cutlassfish/Hairtail; Rabbitfish; Spanish mackerel/Batang/Tenggiri; Marble goby/Soon hock; Kinmedai/Golden eye snapper; Butterfish; Threadfin bream; Silver pomfret; Black pomfret; Coral trout; Leatherjacket; Tamban/Sardinella; Mudskipper; Loach
4 Catla; Hokke/Atka mackerel; Wolf herring/Ikan parang/Dorab; Silver carp; Kohada/Gizzard shad; Tawilis; Hamo/Pike conger; Selar; Empurau; Fusilier; Sayori/Halfbeak; Iwana; Hirame/Olive flounder; Shima aji/Striped jack; Isaki; Kisu; Ocean sunfish; Maliputo; Tigerfish; Kingklip
5 Nodoguro/Blackthroat seaperch; Mebaru; Mola carplet; Shirauo; Shirasu; Singhi; Magur; Pabda; Koi; Tengra; Semah; Kelah/Mahseer; Terubok; Belanak; Ayungin
2 Dorade
3 King mackerel; Sockeye salmon; Flying fish; Sea trout; Largemouth bass; Striped bass; King salmon
4 Bluegill; Roach; Pink salmon; Sunfish
5 Mudfish; Rudd; Batfish; Sweetlips
`, ["fillet", "steak"]),
  defineQuestion("shellfish", "Name a seafood that isn't a fish.", "Shrimp", `
1 Shrimp/Prawn/Prawns/King prawn/Jumbo shrimp; Crab; Lobster/Lobster tail; Mussel/Mussels; Oyster/Oysters/Rock oyster; Clam/Clams/Littleneck clam; Scallop/Scallops
2 Squid/Calamari/Sotong; Octopus; Crayfish/Crawfish; Seaweed; Blue crab; Brown crab; Sea urchin/Uni; Cockle/Cockles; King crab; Tiger prawn/Tiger shrimp; Snow crab; Soft shell crab; Nori; Caviar/Roe
3 Geoduck; Limpet/Limpets; Goose barnacle/Percebes/Barnacle/Kamenote; Mantis shrimp; Spider crab; Stone crab; Krill; Hard clam/Quahog/Cherrystone; Slipper lobster/Moreton Bay bug/Balmain bug; Sea squirt; Mud crab; Green-lipped mussel; Coconut crab; Yabby; Steamer clam/Soft shell clam; Blood cockle/Blood clam/See ham; Marron; Horseshoe crab; Wakame; Hairy crab/Mitten crab; Horsehair crab/Kegani; Red prawn/Carabinero; Surf clam/Hokkigai; Sea grapes/Umibudo; Dulse; Brown shrimp; Manila clam/Asari; Velvet crab; Swimmer crab
4 Paua; Pipi; Tuatua; Toheroa; Sea pineapple/Hoya; Sweet shrimp/Amaebi; Pen shell/Tairagi; Violet/Microcosmus; Murex; Ormer; Turban shell/Sazae; Wedge clam/Tellina/Coquina; Angel wing clam/Diwal; Firefly squid/Hotaru ika; Sea anemone/Ortiguilla; Jonah crab; Loco/Chilean abalone; Piure; Bamboo clam; Flower crab/Blue swimmer crab; Queenie/Queen scallop; Dog cockle; Triton; Laver; Babylonia
5 Palolo/Palolo worm; Spoon worm/Penis fish/Gaebul; Picoroco; Kina; Chiton; Date mussel; Macha; Shipworm/Tamilok; Nautilus; Bouchot; Nerita
2 Lala/Lala clam; Baby octopus
3 Cuttlefish; Langoustine/Scampi/Norway lobster; Abalone/Awabi; Conch; Whelk/Whelks; Sea cucumber; Winkle/Winkles/Periwinkle; Razor clam; Sea snail; Kelp/Kombu; Dungeness crab; Turtle; Jellyfish; Spiny lobster/Rock lobster; Gong gong; River prawn/Freshwater prawn; Ark shell/Akagai; Banana prawn; Spanner crab; Shijimi; Pacific oyster; Green mussel/Asian green mussel
4 Sakura shrimp/Sakura ebi; Botan ebi/Spot prawn; Tsubugai/Tsubu; Hamaguri; Mirugai; Kuruma prawn/Kuruma ebi; Top shell; Rapa whelk; Aka ebi; Shiro ebi; Hanasaki crab; Kuhol
5 Kapis; Curacha/Red frog crab; Imbao
3 Whale; Samphire/Sea asparagus; Crab stick; Fish roe
4 Starfish; Sea slug; Squid ink
`),
  defineQuestion("beef-cut", "Name a cut of beef.", "Sirloin", `
1 Sirloin; Ribeye/Rib eye/Scotch fillet/Cowboy steak; Fillet/Filet mignon/Tenderloin/Filet/Eye fillet; T-bone/Bistecca alla fiorentina; Rump/Rump roast; Brisket/Burnt ends/Breast/Corned beef/Salt beef; Mince/Ground beef
2 Flank/Flank steak/Thin flank; Short rib/Short ribs/Galbi/Kalbi; Chuck/Chuck roast; Porterhouse; New York strip/Strip steak/Striploin; Tomahawk; Tripe; Ox cheek/Beef cheek; Skirt/Skirt steak/Harami; Oxtail/Tail; Prime rib/Rib roast/Rib of beef/Rolled rib/Forerib; Minute steak/Sandwich steak; Tongue; Rib/Back ribs
3 Eye of round; Bottom round; Feather blade/Featherblade; Chuck eye; Blade; Top sirloin; London broil; Delmonico; Braising steak; Cuberoll; Neck; Club steak; Tournedos; Flanken; Medallions; Swiss steak; Baseball steak; Knuckle; Bola; Clod/Shoulder clod; Stewing steak; Thick flank; Vacio; Top blade; Sirloin tip; Marrow bone; Matambre; Leg of mutton cut; Asado de tira; Ranch steak; Cube steak; Teres major/Petite tender; Bolar blade; Karubi; Standing rib roast; Jacob's ladder
4 Bistro steak; Vegas strip; Spider steak/Oyster steak; Cuadril; Cap of ribeye/Spinalis/Ribeye cap; Merlot steak; Sierra cut/Sierra steak; Entrana; Zabuton; Araignee; Culotte; Paleron; Colita de cuadril; Tapa de asado; Lomo; Bife de chorizo; Tafelspitz; Santa Fe cut; Aiguillette; Gite; Poire; Misuji; Ichibo; Pave
5 Merlan; Chuck flap; San Antonio steak; Sankaku; Tucson cut; Peixinho; Fraldinha; Maminha; Cupim/Hump/Zebu hump; Macreuse; Kainomi; Tomosankaku; Sasabara; Velvet steak
2 Shabu shabu slices/Shabu shabu beef; Beef tendon
3 Flat iron/Flat iron steak/Oyster blade; Hanger steak/Hanger/Onglet; Silverside; Shin/Shank/Osso buco/Osso bucco/Gravy beef/Crosscut shank; Picanha/Rump cap/Cap; Tri-tip; Chateaubriand; Bavette/Flap; Top round/Round; Denver steak/Denver; Entrecote; Cote de boeuf; Plate/Short plate; Topside; Chadolbaegi; Finger meat/Rib finger; Beef brisket point/Point end; Chuck tender; Intercostal
4 Anchangsal; Salchisal; Rosu; Kurumi; Kata rosu
5 Togarashi; Sankaku bara; Shinshin; Jebichuri; Buchaesal; Toshisal
2 Shoulder; Loin; Leg; Roasting joint/Beef roast
3 Belly
4 Rib cap
5 Mock tender; Navel; Heel
`, ["steak", "beef"]),
  defineQuestion("squash", "Name a squash, pumpkin, melon or gourd.", "Butternut squash", `
1 Butternut squash/Butternut; Pumpkin/Jack o lantern/Halloween pumpkin/Carving pumpkin; Watermelon/Seedless watermelon; Zucchini/Courgette/Yellow courgette/Round courgette/Green squash; Cucumber/English cucumber/Persian cucumber
2 Cantaloupe/Rockmelon/Cantaloup/Orange melon; Honeydew/Honeydew melon; Acorn squash/Acorn; Spaghetti squash/Spaghetti; Summer squash/Yellow squash; Marrow; Bitter melon/Bitter gourd/Karela/Ampalaya/Peria; Gherkin
3 Sugar pumpkin/Pie pumpkin; Snake gourd; Korean melon/Chamoe; Crenshaw; Hami/Hami melon/Hami gua; Banana squash; Cushaw; Buttercup squash; Pointed gourd/Parwal; Ivy gourd/Tindora/Kovakkai; Cheese pumpkin/Long Island cheese; Jarrahdale; Atlantic giant; Carnival squash; Yubari/Yubari king/Yubari melon; Musque de Provence; Calabaza; Tromboncino; Sweet dumpling; Cucamelon; Densuke/Densuke watermelon; Queensland blue/Blue pumpkin; Gem squash; Armenian cucumber; Sharlyn; Jack be little; Cousa/Mexican squash/Tatuma; Ogen; Cinderella pumpkin/Rouge vif d'etampes; Bennings; Spiny gourd/Kantola/Teasle gourd; Persian melon
4 Marina di Chioggia; Crown melon; Honeynut; Fairytale pumpkin; Futsu/Black futsu; Costata romanesco; Fig leaf gourd/Shark fin melon/Cidra; Triamble; Boston marrow; Lakota; Galeux d'Eysines; Sucrine du Berry; Ronde de Nice; Seminole; Cocozelle; Tinda/Apple gourd; Barattiere; Honey boat; Gac; Candy roaster; Golden nugget; Tigger melon; Cyclanthera/Caigua/Achocha
5 Sibley; Rampicante; Kakai; Styrian/Styrian pumpkin; Tetsukabuto; Winter luxury; Pennsylvania dutch crookneck; Tsamma/Citron melon; Casabanana; Kajari; Shishigatani; Thelma Sanders; Nara melon; Kikuza; Snake melon; West Indian gherkin/Maxixe; Montreal melon
2 Japanese cucumber
3 Kabocha/Japanese pumpkin; Galia/Galia melon; Delicata; Pattypan/Patty pan squash; Winter melon/Ash gourd/Wax gourd/Kundol/Dong gua/White gourd; Hubbard/Blue hubbard; Crookneck; Crown prince/Crown pumpkin; Hokkaido/Red kuri/Onion squash/Uchiki kuri/Hokkaido pumpkin; Turban squash/Turk's turban; Chayote/Choko/Christophine/Mirliton; Piel de sapo/Santa claus melon; Kiwano/Horned melon; Charentais; Calabash/Bottle gourd/Lauki/Opo/Upo/Opo squash; Loofah/Luffa/Ridge gourd/Patola/Angled gourd/Angled luffa; Muskmelon; Canary melon/Yellow melon; Casaba; Monk fruit/Luo han guo; Old cucumber; Korean zucchini/Aehobak; Fuzzy melon/Hairy gourd/Mo gua; Square watermelon; Yellow watermelon; Golden melon
4 Timun suri; Oriental pickling melon/Shirouri/Uri; Tatume; Egusi melon; Mouse melon
5 Loche
2 Winter squash; Melon; Kobocha
3 White pumpkin
4 Harlequin; Munchkin; Lemon cucumber; Straightneck
5 Snow melon
`),
  defineQuestion("potato-dish", "Name a potato dish.", "French fries", `
1 French fries/Chips/Fries/Triple cooked chips/Crinkle cut chips; Mashed potato/Mashed potatoes/Mash/Creamed potatoes/Garlic mash; Baked potato/Jacket potato; Roast potatoes/Roast potato/Rosemary potatoes; Potato salad; Crisps/Potato chips/Pringles; Hash browns/Hash brown; Potato wedges/Wedges; Boiled potatoes/New potatoes
2 Potato gratin/Gratin dauphinois/Dauphinoise potatoes/Dauphinoise; Rosti; Gnocchi; Tater tots; Shepherd's pie; Irish stew; Potatoes au gratin; Steak fries; Latkes/Latke/Potato pancake; Patatas bravas/Bravas; Aloo gobi; Poutine; Hasselback potatoes/Hasselback; Potato skins/Loaded potato skins; Curly fries; Spanish omelette/Tortilla de patatas; Cottage pie; Croquettes/Potato croquette; Potato waffles; Potato soup/Leek and potato soup; Home fries; Waffle fries; Sweet potato fries; Smashed potatoes; Twice baked potato; Loaded fries; Samosa; Pierogi; Potato smiley faces/Smileys
3 Champ; Aligot; Dum aloo; Saag aloo; Janssons frestelse/Jansson's temptation; Lyonnaise potatoes/Lyonnaise; Papas arrugadas; Kartoffelpuffer/Reibekuchen; Potato puree/Pomme puree/Pommes puree; Llapingachos; Causa; Papa a la huancaina; Papa rellena; Skordalia; Lancashire hotpot; Potato farls/Tattie scones; Boulangere potatoes/Pommes boulangere/Boulangère; Salchipapas; Cheesy chips; Stovies; Dirty fries; Potato kugel/Kugel; Korokke; Funeral potatoes; Himmel und erde; Draniki; Nikujaga; Shoestring fries; Jo jos/Jojo potatoes; Dauphine potatoes/Pommes dauphine; Gamja jorim/Korean braised potatoes; Cullen skink; Homity pie; Batata vada; Truffade; Clapshot; Batata harra; Aloo paratha; Tornado potato/Twister fries/Spiral potato; Disco fries; Rumbledethumps; Aloo chaat
4 Pommes soufflees; Stamppot; Hutspot; Frico; Raspeball/Klubb; Pyttipanna/Pytt i panna; Panackelty; Gamjajeon; Pan haggerty; Tortilla paisana; Potato babka/Bulbynnyk; Patatas a la riojana; Potatoes O'Brien; Carapulcra; Rakott krumpli; Kapsalon; Ocopa; Gamja hot dog/Korean potato corn dog; Pommes Sarladaises; Potato candy; Kroppkakor; Locro de papa; Cepelinai; Bramborak/Bramboraky; Kugelis; Papas criollas; Potatoes romanoff
5 Pommes pont neuf; Pastel de papa; Kartoffelkäse; Chuno; Pommes maxim; Rappie pie; Hoppelpoppel; Pommes noisette; Pommes allumettes; Lompe; Tocosh
2 Masala dosa; Japanese potato salad; Potato curry/Curry potato/Curry; Potato curry puff/Curry puff; Honey butter chips
3 Scalloped potatoes; Duchess potatoes/Duchess; Vichyssoise; Colcannon; Pommes Anna; Aloo tikki; Bombay potatoes/Bombay aloo; Fondant potatoes/Fondant potato; Tartiflette; Boxty; Massaman curry; Knish; Lefse; Potato bread; Parmentier potatoes/Parmentier; Raclette; Bubble and squeak; Begedil/Perkedel/Bergedil; Aloo matar; Jeera aloo; Aloo bonda; Gamjatang; Shredded potato stir fry/Tudou si/Shredded potato; Di san xian; Big plate chicken/Dapanji; Aloo gosht; Irio; Kentang balado; Sambal goreng kentang; Mofongo
4 Imomochi; Gamja bokkeum; Aloo posto; Aloo pitika; Aloo baingan; Aloo tama; Kewa datshi; Donat kentang; Jaga bata/Jagabata; Kuku sibzamini; Aloo bhujia; Papas con mojo; Aloo kabli; Maakouda; Batata bhaji; Jhuri bhaja; Papas chorreadas
5 Gamja ongsimi; Aloo ko achar; Aloo chokha; Batata poha
2 Gratin; Fish and chips; Saute potatoes; Potato cakes; Potato pie/Cheese and potato pie; Bangers and mash; Hash/Corned beef hash; Potato casserole; Truffle fries; Parmesan truffle fries; Garlic potatoes; Potato bake
3 Smiley faces/Potato smiles; Fish pie; Chip butty; Salt baked potatoes; Potato stew; Aloo; Pie and mash; Salad nicoise; Potato frittata; Steak and chips
4 Potato scone; Vada pav; Potato pizza; Chaat; Potato galette
5 Coddle
`),
];
