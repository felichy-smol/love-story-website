import { Chess, SQUARES } from './chess-1.4.0.js';

const $ = id => document.getElementById(id);
const types = {p:'pawn',r:'rook',n:'knight',b:'bishop',q:'queen',k:'king'};
const teams = {w:'lavender bunnies',b:'navy kittens'};
const other = color => color === 'w' ? 'b' : 'w';
const initial = () => ({round:1, moves:''});

function figure(color, type) {
  const icon = document.createElement('span');
  icon.className = 'figure';
  icon.style.setProperty('--column', Object.keys(types).indexOf(type)*20 + '%');
  icon.style.setProperty('--row', color === 'w' ? '0%' : '100%');
  icon.setAttribute('aria-hidden','true');
  return icon;
}

function button(parent, label, action, primary=false) {
  const b = document.createElement('button');
  b.textContent = label;
  b.onclick = action;
  if (primary) b.className = 'primary';
  parent.append(b);
  return b;
}

// Keep the full sequence so repeats, castling rights and en passant survive reloads.
function replay(state) {
  if (!Number.isSafeInteger(state.round) || state.round < 1 || typeof state.moves !== 'string')
    throw new Error('Invalid chess game');
  const game = new Chess(), history = [];
  for (const token of state.moves ? state.moves.split(' ') : []) {
    if (!/^[a-h][1-8][a-h][1-8][qrbn]?$/.test(token)) throw new Error('Invalid move');
    history.push(game.move({from:token.slice(0,2), to:token.slice(2,4), promotion:token[4]}));
  }
  return {game, history};
}

export function createBoard(ref, connection, winter, names) {
  const board = $('chessBoard'), choice = $('chessChoice'), actions = $('chessActions');
  let state, game, history, selected, destinations = [], connected = false;
  let active = false, writing = false, error = '', hint = '';
  const seat = color => color === 'w' ? (state.round-1)%2 : state.round%2;
  const name = color => names()[seat(color)] || teams[color];
  const mine = () => winter.person() === null ? null : seat('w') === Number(winter.person()) ? 'w' : 'b';
  const ended = () => !!(state.resigned || state.draw || game.isGameOver());
  const myTurn = () => !ended() && mine() === game.turn();
  const canAct = () => active && connected && !writing && !error && state && mine();

  function resetChoice() {
    choice.close();
    selected = null;
    destinations = [];
    hint = '';
  }
  function choose(title, options) {
    $('choiceTitle').textContent = title;
    $('choiceButtons').replaceChildren();
    for (const {label,action,piece} of options) {
      const b = button($('choiceButtons'), label, () => {
        choice.close();
        action();
      }, !piece);
      if (piece) b.prepend(figure(mine(),piece));
    }
    choice.showModal();
  }
  $('choiceCancel').onclick = () => choice.close();
  $('chessMe').onclick = winter.pickPerson;
  for (const [type,label] of Object.entries(types)) {
    const item = document.createElement('div'), caption = document.createElement('b');
    caption.textContent = label;
    item.append(figure('w',type),figure('b',type),caption);
    $('pieceGuide').append(item);
  }

  // Compare the entire snapshot inside a server transaction. Never replay a tap
  // against a different position, including another tab's move or a rematch.
  async function commit(next) {
    if (!canAct()) return;
    const expected = state;
    writing = true;
    resetChoice();
    render();
    try {
      const result = await ref.transaction(current => {
        const actual = current ?? initial();
        if (['round','moves','offer','draw','resigned'].some(k => actual[k] !== expected[k])) return;
        return next;
      }, undefined, false);
      if (!result.committed) hint = 'the board changed. check the latest move ♡';
    } catch {
      hint = 'couldn’t save that. check your connection and try again.';
    } finally {
      writing = false;
      if (active) render();
    }
  }

  function play(move) {
    if (!canAct() || !myTurn()) return;
    const token = move.from + move.to + (move.promotion || '');
    commit({round:state.round, moves:[state.moves,token].filter(Boolean).join(' ')});
  }
  function tap(square) {
    if (winter.person() === null) return winter.pickPerson();
    if (!canAct() || !myTurn()) return;
    const legal = destinations.filter(move => move.to === square);
    if (legal.length > 1) {
      choose('who should your pawn become?', legal.slice().reverse().map(move => ({
        label:types[move.promotion], piece:move.promotion, action:() => play(move)
      })));
      return;
    }
    if (legal.length) return play(legal[0]);
    const piece = game.get(square);
    if (piece?.color === mine() && square !== selected) {
      selected = square;
      destinations = game.moves({square,verbose:true});
      hint = `${types[piece.type]} on ${square} · ` + (destinations.length ?
        'tap a highlighted square' : 'no legal moves here');
    } else resetChoice();
    renderSquares();
    renderHint();
  }

  const squares = SQUARES.map(() => {
    const b = button(board,'',() => tap(b.dataset.square));
    return b;
  });
  function renderSquares() {
    const last = history[history.length-1], check = game.inCheck();
    const reverse = mine() === 'b';
    squares.forEach((b,index) => {
      const square = SQUARES[reverse ? 63-index : index];
      const piece = game.get(square);
      b.dataset.square = square;
      b.className = (Math.floor(index/8)+index)%2 ? 'shade' : '';
      b.replaceChildren();
      let label = square;
      if (piece) {
        b.append(figure(piece.color,piece.type));
        label += ', ' + (piece.color === 'w' ? 'lavender ' : 'navy ') + types[piece.type];
        if (check && piece.color === game.turn() && piece.type === 'k') b.classList.add('check');
      }
      if (square === last?.from || square === last?.to) b.classList.add('last');
      if (square === selected) b.classList.add('selected');
      if (destinations.some(m => m.to === square)) {
        b.classList.add('target');
        if (piece) b.classList.add('capture');
        label += ', legal destination';
      }
      b.setAttribute('aria-label',label);
      b.setAttribute('aria-pressed',String(square === selected));
      function coord(text,cls) {
        const span = document.createElement('span');
        span.className = 'coord '+cls;
        span.textContent = text;
        b.append(span);
      }
      if (index%8 === 0) coord(square[1],'rank');
      if (index >= 56) coord(square[0],'file');
    });
  }
  function renderPlayer(id,color) {
    const row = $(id), team = document.createElement('small');
    team.textContent = teams[color];
    row.classList.toggle('turn', !ended() && game.turn() === color);
    const player = document.createElement('span');
    player.textContent = name(color) + (mine() === color ? ' · you' : '');
    row.replaceChildren(figure(color,'k'), player, team);
  }
  function renderHistory() {
    const list = $('chessHistory');
    list.replaceChildren();
    history.forEach((move,i) => {
      if (i%2 === 0) list.append(document.createElement('li'));
      const span = document.createElement('span');
      span.textContent = move.san;
      list.lastChild.append(span);
    });
    $('historyTitle').textContent = 'our moves · game ' + state.round;
    if (!history.length) list.textContent = 'no moves yet';
  }
  function renderHint() {
    const last = history[history.length-1];
    $('chessHint').textContent = hint || (state.offer ?
      `${name(state.offer)} offered a draw. the next move cancels it.` : last ?
      `last move: ${types[last.piece]} ${last.from} → ${last.to} (${last.san})` :
      'lavender goes first · tap a piece to begin');
  }
  function message() {
    if (error) return error;
    if (!connected) return 'waiting for a connection…';
    if (writing) return 'saving…';
    if (!state) return 'opening the board…';
    if (state.resigned) return `${name(other(state.resigned))} wins by resignation ♡`;
    if (game.isCheckmate()) return `checkmate · ${name(other(game.turn()))} wins!`;
    if (state.draw) return 'draw by agreement ♡';
    if (game.isStalemate()) return 'stalemate · a draw!';
    if (game.isThreefoldRepetition()) return 'draw · threefold repetition';
    if (game.isInsufficientMaterial()) return 'draw · insufficient material';
    if (game.isDraw()) return 'draw · fifty-move rule';
    if (!mine()) return 'pick your name to play ♡';
    return (game.inCheck() ? 'check! · ' : '') +
      (myTurn() ? 'your turn ♡' : `waiting for ${name(game.turn())}`);
  }
  function renderActions() {
    actions.replaceChildren();
    if (!state || writing || error || !connected) return;
    if (!mine()) {
      button(actions,'pick your name',winter.pickPerson,true);
    } else if (ended()) {
      button(actions,'play again',() => choose('swap sides and start a new game?',[
        {label:'start game',action:() => commit({round:state.round+1,moves:''})}
      ]),true);
    } else {
      if (state.offer && state.offer !== mine()) {
        button(actions,'accept draw',() => commit({...state,offer:null,draw:true}),true);
      } else if (!state.offer && history.length) {
        button(actions,'offer draw',() => commit({...state,offer:mine()}));
      }
      if (state.offer) button(actions,state.offer === mine() ? 'withdraw offer' : 'decline',
        () => commit({...state,offer:null}));
      if (history.length) button(actions,'resign',() => choose('resign this game?',[
        {label:'yes, resign',action:() => commit({...state,offer:null,resigned:mine()})}
      ]));
    }
  }
  function render() {
    const status = $('chessStatus');
    status.textContent = message();
    const turn = !!(canAct() && myTurn());
    status.classList.toggle('mine',turn);
    status.classList.toggle('warning',!!error || !!(game && game.inCheck()));
    $('chessTab').classList.toggle('your-turn',turn);
    $('chessTab').setAttribute('aria-label',turn ? 'chess, your turn' : 'chess');
    $('chessMe').textContent = winter.person() === null ? 'pick your name' : 'switch player';
    renderActions();
    if (!state) return;
    renderPlayer('chessTop',other(mine() || 'w'));
    renderPlayer('chessBottom',mine() || 'w');
    renderSquares();
    renderHint();
  }
  function receive(snapshot) {
    if (!active) return;
    resetChoice();
    try {
      const latest = snapshot.val() ?? initial();
      ({game,history} = replay(latest));
      state = latest;
      error = '';
      renderHistory();
    } catch {
      error = 'couldn’t read this game. no moves have been changed.';
    }
    render();
  }
  function online(snapshot) {
    connected = snapshot.val() === true;
    if (!connected) resetChoice();
    render();
  }
  document.addEventListener('personchanged', () => { if (active) {resetChoice();render();} });
  document.addEventListener('namesupdated', () => { if (active) render(); });
  return {
    open() {
      if (active) return;
      active = true;
      connection.on('value',online);
      ref.on('value', receive, () => {
        error = 'couldn’t open the shared board. check database access.';
        render();
      });
    },
    close() {
      active = connected = false;
      connection.off('value',online);
      ref.off('value',receive);
      resetChoice();
      state = game = null;
      render();
    }
  };
}
