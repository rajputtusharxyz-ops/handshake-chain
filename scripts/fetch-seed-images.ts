import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fetchWikimediaPortrait } from "../src/lib/wikimedia";

interface RawPerson {
  id: string;
  name: string;
  aliases: string[];
  short_description: string;
  wiki_query: string;
}

const RAW_PEOPLE: RawPerson[] = [
  // Launch Week Start & Destination Figures
  {
    id: "mc-stan",
    name: "MC Stan",
    aliases: ["Altaf Tadavi", "Stan", "Basti Ka Hasti"],
    short_description: "Indian rapper, producer, and Bigg Boss 16 winner",
    wiki_query: "MC Stan",
  },
  {
    id: "donald-trump",
    name: "Donald Trump",
    aliases: ["Trump", "Donald J. Trump", "POTUS"],
    short_description: "45th & 47th President of the United States",
    wiki_query: "Donald Trump",
  },
  {
    id: "puneet-superstar",
    name: "Puneet Superstar",
    aliases: ["Lord Puneet", "Prakash Kumar", "Puneet"],
    short_description: "Viral Indian internet personality and meme icon",
    wiki_query: "Puneet Superstar",
  },
  {
    id: "kanye-west",
    name: "Kanye West",
    aliases: ["Ye", "Yeezy", "Kanye"],
    short_description: "Grammy-winning American rapper, producer, and designer",
    wiki_query: "Kanye West",
  },
  {
    id: "samay-raina",
    name: "Samay Raina",
    aliases: ["Samay", "Supreme Leader"],
    short_description: "Indian stand-up comedian, chess streamer, and Latent host",
    wiki_query: "Samay Raina",
  },
  {
    id: "cristiano-ronaldo",
    name: "Cristiano Ronaldo",
    aliases: ["CR7", "Ronaldo"],
    short_description: "Portuguese football icon and five-time Ballon d'Or winner",
    wiki_query: "Cristiano Ronaldo",
  },
  {
    id: "johnny-sins",
    name: "Johnny Sins",
    aliases: ["Steven Wolfe", "Sins"],
    short_description: "American internet meme icon and adult film actor",
    wiki_query: "Johnny Sins",
  },
  {
    id: "vaibhav-sooryavanshi",
    name: "Vaibhav Sooryavanshi",
    aliases: ["Vaibhav Suryavanshi", "Vaibhav"],
    short_description: "Teenage Indian batting prodigy for Rajasthan Royals",
    wiki_query: "Vaibhav Suryavanshi",
  },
  {
    id: "elvish-yadav",
    name: "Elvish Yadav",
    aliases: ["Elvish", "Siddharth Yadav", "Rao Sahab"],
    short_description: "Indian YouTuber and Bigg Boss OTT 2 winner",
    wiki_query: "Elvish Yadav",
  },
  {
    id: "elon-musk",
    name: "Elon Musk",
    aliases: ["Musk", "Technoking"],
    short_description: "CEO of Tesla, SpaceX, and owner of X",
    wiki_query: "Elon Musk",
  },
  {
    id: "virat-kohli",
    name: "Virat Kohli",
    aliases: ["Kohli", "King Kohli", "Cheeku"],
    short_description: "Indian cricket superstar and former national captain",
    wiki_query: "Virat Kohli",
  },
  {
    id: "travis-scott",
    name: "Travis Scott",
    aliases: ["La Flame", "Jacques Webster", "Cactus Jack"],
    short_description: "American rapper, producer, and Astroworld hitmaker",
    wiki_query: "Travis Scott",
  },
  {
    id: "ishowspeed",
    name: "IShowSpeed",
    aliases: ["Speed", "Darren Watkins Jr.", "Darren Watkins"],
    short_description: "Viral American livestreamer and internet personality",
    wiki_query: "IShowSpeed",
  },
  {
    id: "mahatma-gandhi",
    name: "Mahatma Gandhi",
    aliases: ["Gandhi", "Mohandas Gandhi", "Bapu"],
    short_description: "Leader of India's nonviolent independence movement",
    wiki_query: "Mahatma Gandhi",
  },
  {
    id: "magnus-carlsen",
    name: "Magnus Carlsen",
    aliases: ["Magnus", "Carlsen"],
    short_description: "Five-time World Chess Champion from Norway",
    wiki_query: "Magnus Carlsen",
  },
  {
    id: "ms-dhoni",
    name: "MS Dhoni",
    aliases: ["Dhoni", "Mahi", "Captain Cool", "Thala"],
    short_description: "World Cup-winning Indian cricket captain",
    wiki_query: "MS Dhoni",
  },
  // Indian Creators
  {
    id: "arpit-bala",
    name: "Arpit Bala",
    aliases: ["Arpit", "Bala"],
    short_description: "Indian musician, streamer, and internet satirist",
    wiki_query: "Arpit Bala",
  },
  {
    id: "carryminati",
    name: "CarryMinati",
    aliases: ["Carry", "Ajey Nagar"],
    short_description: "India's most-subscribed solo comedy YouTuber and roaster",
    wiki_query: "CarryMinati",
  },
  {
    id: "bhuvan-bam",
    name: "Bhuvan Bam",
    aliases: ["BB", "BB Ki Vines", "Titu Mama"],
    short_description: "Indian comedian, actor, and creator of BB Ki Vines",
    wiki_query: "Bhuvan Bam",
  },
  {
    id: "ashish-chanchlani",
    name: "Ashish Chanchlani",
    aliases: ["Ashish", "ACV"],
    short_description: "Indian sketch-comedy creator and YouTuber",
    wiki_query: "Ashish Chanchlani",
  },
  {
    id: "tanmay-bhat",
    name: "Tanmay Bhat",
    aliases: ["Tanmay", "AIB Tanmay"],
    short_description: "Indian comedian, YouTuber, and Moonshot co-founder",
    wiki_query: "Tanmay Bhat",
  },
  {
    id: "raj-shamani",
    name: "Raj Shamani",
    aliases: ["Shamani", "Figuring Out"],
    short_description: "Indian podcaster and creator of Figuring Out",
    wiki_query: "Raj Shamani",
  },
  // Streamers
  {
    id: "kai-cenat",
    name: "Kai Cenat",
    aliases: ["Kai"],
    short_description: "Record-breaking Twitch streamer and content creator",
    wiki_query: "Kai Cenat",
  },
  {
    id: "mrbeast",
    name: "MrBeast",
    aliases: ["Jimmy Donaldson", "Mr Beast"],
    short_description: "Most-subscribed YouTuber in the world",
    wiki_query: "MrBeast",
  },
  {
    id: "xqc",
    name: "xQc",
    aliases: ["Felix Lengyel", "xQcOW"],
    short_description: "Canadian Twitch & Kick livestreamer",
    wiki_query: "xQc",
  },
  // Music
  {
    id: "badshah",
    name: "Badshah",
    aliases: ["Aditya Prateek Singh Sisodia"],
    short_description: "Indian rapper, singer, and Bollywood hitmaker",
    wiki_query: "Badshah (rapper)",
  },
  {
    id: "diljit-dosanjh",
    name: "Diljit Dosanjh",
    aliases: ["Diljit"],
    short_description: "Punjabi music superstar and Coachella performer",
    wiki_query: "Diljit Dosanjh",
  },
  {
    id: "drake",
    name: "Drake",
    aliases: ["Aubrey Graham", "Drizzy", "Champagne Papi"],
    short_description: "Canadian rapper and global chart-topping artist",
    wiki_query: "Drake (musician)",
  },
  {
    id: "taylor-swift",
    name: "Taylor Swift",
    aliases: ["Swift", "T-Swift"],
    short_description: "American pop icon and Eras Tour record-breaker",
    wiki_query: "Taylor Swift",
  },
  {
    id: "ed-sheeran",
    name: "Ed Sheeran",
    aliases: ["Sheeran"],
    short_description: "British singer-songwriter and global arena headliner",
    wiki_query: "Ed Sheeran",
  },
  {
    id: "lata-mangeshkar",
    name: "Lata Mangeshkar",
    aliases: ["Lata Didi", "Lataji"],
    short_description: "Legendary Indian playback singer and Bharat Ratna laureate",
    wiki_query: "Lata Mangeshkar",
  },
  // Cricket
  {
    id: "rohit-sharma",
    name: "Rohit Sharma",
    aliases: ["Hitman", "Rohit", "Ro"],
    short_description: "Indian cricket captain and ODI double-centurion",
    wiki_query: "Rohit Sharma",
  },
  {
    id: "sachin-tendulkar",
    name: "Sachin Tendulkar",
    aliases: ["Sachin", "Master Blaster", "God of Cricket"],
    short_description: "Indian cricket legend with 100 international centuries",
    wiki_query: "Sachin Tendulkar",
  },
  // Bollywood & Global
  {
    id: "shah-rukh-khan",
    name: "Shah Rukh Khan",
    aliases: ["SRK", "King Khan", "Badshah of Bollywood"],
    short_description: "Indian film superstar and Kolkata Knight Riders co-owner",
    wiki_query: "Shah Rukh Khan",
  },
  {
    id: "salman-khan",
    name: "Salman Khan",
    aliases: ["Bhai", "Sallu", "Bhaijaan"],
    short_description: "Indian film star and longtime Bigg Boss host",
    wiki_query: "Salman Khan",
  },
  {
    id: "ranveer-singh",
    name: "Ranveer Singh",
    aliases: ["Ranveer"],
    short_description: "Indian actor known for high-energy roles and Bold Care",
    wiki_query: "Ranveer Singh",
  },
  {
    id: "alia-bhatt",
    name: "Alia Bhatt",
    aliases: ["Alia"],
    short_description: "National Award-winning Indian and Hollywood actress",
    wiki_query: "Alia Bhatt",
  },
  {
    id: "deepika-padukone",
    name: "Deepika Padukone",
    aliases: ["Deepika"],
    short_description: "Indian actress and global luxury brand ambassador",
    wiki_query: "Deepika Padukone",
  },
  {
    id: "amitabh-bachchan",
    name: "Amitabh Bachchan",
    aliases: ["Big B", "Sr Bachchan"],
    short_description: "Iconic Indian actor and Kaun Banega Crorepati host",
    wiki_query: "Amitabh Bachchan",
  },
  {
    id: "priyanka-chopra",
    name: "Priyanka Chopra",
    aliases: ["PeeCee", "Priyanka Chopra Jonas"],
    short_description: "Indian actress, producer, and global star",
    wiki_query: "Priyanka Chopra",
  },
  {
    id: "anushka-sharma",
    name: "Anushka Sharma",
    aliases: ["Anushka"],
    short_description: "Bollywood actress and film producer",
    wiki_query: "Anushka Sharma",
  },
  {
    id: "lionel-messi",
    name: "Lionel Messi",
    aliases: ["Messi", "Leo Messi", "LM10"],
    short_description: "Argentine World Cup-winning football legend",
    wiki_query: "Lionel Messi",
  },
  {
    id: "david-beckham",
    name: "David Beckham",
    aliases: ["Beckham", "Becks"],
    short_description: "English football icon and Inter Miami co-owner",
    wiki_query: "David Beckham",
  },
  {
    id: "viswanathan-anand",
    name: "Viswanathan Anand",
    aliases: ["Vishy", "Vishy Anand", "Anand"],
    short_description: "Five-time World Chess Champion from India",
    wiki_query: "Viswanathan Anand",
  },
  {
    id: "joe-russo",
    name: "Joe Russo",
    aliases: ["Russo Brothers"],
    short_description: "Co-director of Avengers: Endgame and Citadel producer",
    wiki_query: "Russo brothers",
  },
  {
    id: "jawaharlal-nehru",
    name: "Jawaharlal Nehru",
    aliases: ["Nehru", "Pandit Nehru"],
    short_description: "First Prime Minister of independent India",
    wiki_query: "Jawaharlal Nehru",
  },
  {
    id: "bill-gates",
    name: "Bill Gates",
    aliases: ["Gates"],
    short_description: "Microsoft co-founder and global philanthropist",
    wiki_query: "Bill Gates",
  },
];

async function main() {
  const results = [];
  for (const person of RAW_PEOPLE) {
    const meta = await fetchWikimediaPortrait(person.wiki_query);
    console.log(
      person.name,
      meta ? `OK -> ${meta.imageUrl} (${meta.imageLicense})` : "MISSING"
    );
    results.push({
      id: person.id,
      name: person.name,
      aliases: person.aliases,
      short_description: person.short_description,
      image_url: meta?.imageUrl ?? "",
      image_author: meta?.imageAuthor ?? "Wikimedia Commons",
      image_license: meta?.imageLicense ?? "Public domain",
      image_source_page:
        meta?.imageSourcePage ??
        `https://en.wikipedia.org/wiki/${encodeURIComponent(person.wiki_query.replace(/ /g, "_"))}`,
    });
    await new Promise((r) => setTimeout(r, 120));
  }

  const outPath = resolve("src/data/seed-people.json");
  mkdirSync(dirname(outPath), { recursive: true });
  writeFileSync(outPath, JSON.stringify(results, null, 2) + "\n", "utf8");
  console.log(`Wrote ${results.length} people to ${outPath}`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
