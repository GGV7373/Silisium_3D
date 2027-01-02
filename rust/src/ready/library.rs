//! data/library.json: the patterns, shapes, materials and worlds that js/scene/scenes.js has too.
//! Not in the WebAssembly file, since the page sends the workers a finished scene.
use serde::Deserialize;
use std::collections::BTreeMap;

type Names = BTreeMap<String, String>;

#[derive(Deserialize, Debug)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct Library {
    pub patterns: Names,
    pub bumps: Names,
    pub shines: Names,
    pub covers: Names,
    pub cloth: Vec<String>,
    pub one_color: Vec<String>,
    pub shapes: Names,
    /// the value of everything a material leaves out
    pub material: Material,
    pub materials: BTreeMap<String, Material>,
    pub outlines: BTreeMap<String, Outline>,
    pub skies: BTreeMap<String, Sky>,
    pub floors: Names,
    pub floor_colors: BTreeMap<String, World>,
    /// the value of everything a world leaves out
    pub world: World,
    pub worlds: BTreeMap<String, World>,
}

// Structs where a field that is not known is an error, so a typing mistake is found
macro_rules! parts {
    ($($(#[$doc:meta])* $name:ident { $($k:ident: $t:ty),+ $(,)? })+) => {
        $($(#[$doc])* #[derive(Deserialize, Debug, Clone)]
        #[serde(deny_unknown_fields)]
        pub struct $name { $(pub $k: $t),+ })+
    };
}
type Num = Option<f64>;
type Text = Option<String>;
parts! {
    Material {
        tex: Text, a: Text, b: Text, refl: Num, glass: Num, gloss: Num, k: Num, glow: Num,
        bend: Num, blur: Num, bump: Text, rise: Num, oil: Num, shine: Text, much: Num, cover: Text, lay: Num, words: Text, run: Num,
    }
    Outline { n: String, h: f64, p: Vec<[f64; 2]> }
    Sky {
        n: String, r: Vec<(f64, String)>, amb: [f64; 3], sun: [f64; 3], cloud: String, m1: String,
        m2: String,
    }
    World {
        sky: Text, top: Text, mid: Text, low: Text, sunc: Text, sunp: Num, clouds: Num,
        stars: Option<bool>, mount: Num, city: Num, planet: Num, paz: Num, palt: Num, pcol: Text, ptop: Text, bars: Num, saz: Num,
        salt: Num, floor: Text, fa: Text, fb: Text, frefl: Num, ft: Num, deep: Num,
        refl: Option<bool>, shad: Option<bool>, soft: Num, rays: Num, haze: Num, halo: Num,
    }
}
pub fn library() -> serde_json::Result<Library> {
    serde_json::from_str(include_str!("../../../data/library.json"))
}

#[test]
fn reads_the_library() {
    let l = library().unwrap();
    for (n, m) in &l.materials {
        assert!(m.tex.as_ref().is_none_or(|t| l.patterns.contains_key(t)), "{n}: pattern");
        assert!(m.bump.as_ref().is_none_or(|b| l.bumps.contains_key(b)), "{n}: bumps");
    }
}
