import img2048 from '../../assets/images/game_2048_v2_1797685832459.jpg';
import imgArrowPuzzle from '../../assets/images/game_arrow_puzzle_1797685745812.jpg';
import imgBasketball from '../../assets/images/game_basketball_shot_1797685800996.jpg';
import imgBrickBreaker from '../../assets/images/game_brick_breaker_1797685803337.jpg';
import imgBubbleShooter from '../../assets/images/game_bubble_shooter_1797685771651.jpg';
import imgCandyMatch from '../../assets/images/game_candy_match_1797685804462.jpg';
import imgCarRacing from '../../assets/images/game_car_racing_1797685716346.jpg';
import imgChessAi from '../../assets/images/game_chess_ai_1797685802335.jpg';
import imgCookingFever from '../../assets/images/game_cooking_fever_1797685741815.jpg';
import imgDinoSurvivor from '../../assets/images/game_dino_survivor_1797685744132.jpg';
import imgFlyingBird from '../../assets/images/game_flying_bird_1797685773161.jpg';
import imgFruitSlice from '../../assets/images/game_fruit_slice_1797685772890.jpg';
import imgGoldMiner from '../../assets/images/game_gold_miner_1797685805087.jpg';
import imgLudoKing from '../../assets/images/game_ludo_king_1797685715894.jpg';
import imgMemoryCard from '../../assets/images/game_memory_card_1797685775787.jpg';
import imgMinesweeper from '../../assets/images/game_minesweeper_1797685801946.jpg';
import imgPaperIo from '../../assets/images/game_paper_io_1797685714386.jpg';
import imgPerfectLanding from '../../assets/images/game_perfect_landing_1797685744187.jpg';
import imgPianoTiles from '../../assets/images/game_piano_tiles_1797685744309.jpg';
import imgRealBus from '../../assets/images/game_real_bus_driving_1797685742311.jpg';
import imgSharkEvo from '../../assets/images/game_shark_evolution_1797685712091.jpg';
import imgSnakeIo from '../../assets/images/game_snake_io_1797685712306.jpg';
import imgTempleRun from '../../assets/images/game_temple_run_1797685715769.jpg';
import imgTetris from '../../assets/images/game_tetris_classic_1797685767712.jpg';
import imgTicTacToe from '../../assets/images/game_tic_tac_toe_1797685773919.jpg';
import imgVlinder from '../../assets/images/game_vlinder_dressup_1797685744440.jpg';
import imgWaterSort from '../../assets/images/game_water_sort_1797685802727.jpg';
import imgWoodBlock from '../../assets/images/game_wood_block_1797685771554.jpg';
import imgWordGuess from '../../assets/images/game_word_guess_1797685805919.jpg';
import imgWordSearch from '../../assets/images/game_word_search_1797685744403.jpg';

export const GAME_COVER_ART: Record<string, string> = {
  'snake-io': imgSnakeIo,
  'real-bus-driving': imgRealBus,
  'perfect-landing': imgPerfectLanding,
  'dino-survivor': imgDinoSurvivor,
  'ludo-king': imgLudoKing,
  'arrow-puzzle': imgArrowPuzzle,
  'cooking-fever': imgCookingFever,
  'word-search': imgWordSearch,
  'vlinder-dressup': imgVlinder,
  'paper-io': imgPaperIo,
  'temple-run': imgTempleRun,
  'shark-evolution': imgSharkEvo,
  'piano-tiles': imgPianoTiles,
  'car-racing': imgCarRacing,
  '2048-puzzle': img2048,
  'tetris-classic': imgTetris,
  'bubble-shooter': imgBubbleShooter,
  'fruit-slice': imgFruitSlice,
  'wood-block': imgWoodBlock,
  'flying-bird': imgFlyingBird,
  'memory-card': imgMemoryCard,
  'tic-tac-toe': imgTicTacToe,
  'chess-ai': imgChessAi,
  'water-sort': imgWaterSort,
  'brick-breaker': imgBrickBreaker,
  'basketball-shot': imgBasketball,
  'minesweeper': imgMinesweeper,
  'candy-match': imgCandyMatch,
  'gold-miner': imgGoldMiner,
  'word-guess': imgWordGuess,
};

export interface GameThemeMeta {
  stageBg: string;
  barBg: string;
  accent: string;
  accentText: string;
  rating: string;
}

export const GAME_THEMES: Record<string, GameThemeMeta> = {
  'snake-io': { stageBg: '#0b1026', barBg: '#12183a', accent: '#38bdf8', accentText: '#081226', rating: '4.8' },
  'real-bus-driving': { stageBg: '#0e2235', barBg: '#14304a', accent: '#facc15', accentText: '#1e1b04', rating: '4.7' },
  'perfect-landing': { stageBg: '#0c2742', barBg: '#103457', accent: '#38bdf8', accentText: '#082f49', rating: '4.8' },
  'dino-survivor': { stageBg: '#27140d', barBg: '#3d1e12', accent: '#fb923c', accentText: '#2c0f06', rating: '4.7' },
  'ludo-king': { stageBg: '#2d1216', barBg: '#421a20', accent: '#fbbf24', accentText: '#2b1202', rating: '4.9' },
  'arrow-puzzle': { stageBg: '#101c2c', barBg: '#192b42', accent: '#60a5fa', accentText: '#082f49', rating: '4.6' },
  'cooking-fever': { stageBg: '#2c1509', barBg: '#44200e', accent: '#f97316', accentText: '#2c0f06', rating: '4.8' },
  'word-search': { stageBg: '#1a2736', barBg: '#24364a', accent: '#fbbf24', accentText: '#1e1b04', rating: '4.6' },
  'vlinder-dressup': { stageBg: '#2b1236', barBg: '#3f194f', accent: '#f472b6', accentText: '#3b0764', rating: '4.7' },
  'paper-io': { stageBg: '#0f172a', barBg: '#1e293b', accent: '#38bdf8', accentText: '#0f172a', rating: '4.9' },
  'temple-run': { stageBg: '#1e160d', barBg: '#332312', accent: '#f59e0b', accentText: '#2b1202', rating: '4.9' },
  'shark-evolution': { stageBg: '#041f36', barBg: '#073257', accent: '#22d3ee', accentText: '#083344', rating: '4.8' },
  'piano-tiles': { stageBg: '#0a0a1f', barBg: '#141438', accent: '#818cf8', accentText: '#0f0a2e', rating: '4.8' },
  'car-racing': { stageBg: '#17171f', barBg: '#242430', accent: '#ef4444', accentText: '#ffffff', rating: '4.9' },
  '2048-puzzle': { stageBg: '#2e251c', barBg: '#423528', accent: '#f59e0b', accentText: '#2b1202', rating: '4.8' },
  'tetris-classic': { stageBg: '#0b0e24', barBg: '#151a3d', accent: '#22d3ee', accentText: '#082f49', rating: '4.9' },
  'bubble-shooter': { stageBg: '#12132e', barBg: '#1c1e4a', accent: '#f472b6', accentText: '#2e1065', rating: '4.8' },
  'fruit-slice': { stageBg: '#29150b', barBg: '#3d2010', accent: '#fb7185', accentText: '#2b0910', rating: '4.8' },
  'wood-block': { stageBg: '#2b1b10', barBg: '#402919', accent: '#f59e0b', accentText: '#2b1202', rating: '4.7' },
  'flying-bird': { stageBg: '#0c2b47', barBg: '#103c63', accent: '#facc15', accentText: '#291c02', rating: '4.7' },
  'memory-card': { stageBg: '#131633', barBg: '#1e2352', accent: '#a78bfa', accentText: '#1e1b4b', rating: '4.6' },
  'tic-tac-toe': { stageBg: '#121826', barBg: '#1d263b', accent: '#38bdf8', accentText: '#0f172a', rating: '4.7' },
  'chess-ai': { stageBg: '#1f1611', barBg: '#302219', accent: '#eab308', accentText: '#1c1204', rating: '4.9' },
  'water-sort': { stageBg: '#0e1726', barBg: '#17253d', accent: '#38bdf8', accentText: '#0f172a', rating: '4.8' },
  'brick-breaker': { stageBg: '#090d21', barBg: '#131b3d', accent: '#f43f5e', accentText: '#ffffff', rating: '4.7' },
  'basketball-shot': { stageBg: '#13263d', barBg: '#1d3859', accent: '#f97316', accentText: '#ffffff', rating: '4.8' },
  'minesweeper': { stageBg: '#1f2937', barBg: '#374151', accent: '#ef4444', accentText: '#ffffff', rating: '4.6' },
  'candy-match': { stageBg: '#2e0f3d', barBg: '#45175c', accent: '#f472b6', accentText: '#3b0764', rating: '4.9' },
  'gold-miner': { stageBg: '#291a0a', barBg: '#402910', accent: '#facc15', accentText: '#2b1202', rating: '4.8' },
  'word-guess': { stageBg: '#182436', barBg: '#24354f', accent: '#22c55e', accentText: '#052e16', rating: '4.8' },
};
