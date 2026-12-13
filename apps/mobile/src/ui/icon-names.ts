import type { AndroidSymbol, SFSymbol } from "expo-symbols";

type Entry = {
  ios: SFSymbol | null;
  /** The SF Symbol for the selected or solid state. */
  iosFilled: SFSymbol | null;
  android: AndroidSymbol | null;
  /**
   * What an iOS older than `below` draws instead: the symbol above only
   * exists from that release on, and a missing symbol draws nothing.
   */
  older?: { below: number; ios: SFSymbol; iosFilled: SFSymbol };
};

/** Gives an entry the symbol older iOS releases draw in its place. */
function since<E extends Entry, I extends SFSymbol, F extends SFSymbol = I>(
  below: number,
  entry: E,
  ios: I,
  iosFilled?: F,
) {
  return {
    ...entry,
    older: { below, ios, iosFilled: (iosFilled ?? ios) as F },
  };
}

/** A symbol on both platforms; the solid SF variant defaults to the same name. */
function symbol<
  I extends SFSymbol,
  A extends AndroidSymbol,
  F extends SFSymbol = I,
>(ios: I, android: A, iosFilled?: F) {
  return { ios, iosFilled: (iosFilled ?? ios) as F, android };
}

/**
 * The app's icons by meaning. The one table that says which SF Symbol (iOS)
 * and which Material Symbol (Android) draws each of them; a name that does
 * not exist on a platform fails the type check.
 */
export const ICONS = {
  alertCircle: symbol(
    "exclamationmark.circle",
    "error",
    "exclamationmark.circle.fill",
  ),
  arrowLeft: symbol("arrow.left", "arrow_back"),
  arrowRight: symbol("arrow.right", "arrow_forward"),
  arrowUpRight: symbol("arrow.up.right", "arrow_outward"),
  bed: symbol("bed.double", "bed", "bed.double.fill"),
  bedDouble: symbol("bed.double", "hotel", "bed.double.fill"),
  bell: symbol("bell", "notifications", "bell.fill"),
  bellOff: symbol("bell.slash", "notifications_off", "bell.slash.fill"),
  bike: symbol("bicycle", "directions_bike"),
  binoculars: symbol("binoculars", "travel_explore", "binoculars.fill"),
  book: symbol("book", "menu_book", "book.fill"),
  bookmark: symbol("bookmark", "bookmark", "bookmark.fill"),
  bookmarkCheck: symbol("bookmark", "bookmark_added", "bookmark.fill"),
  building: symbol("building.2", "apartment", "building.2.fill"),
  bus: symbol("bus", "directions_bus", "bus.fill"),
  calendar: symbol("calendar", "calendar_month"),
  camera: symbol("camera", "photo_camera", "camera.fill"),
  car: symbol("car", "directions_car", "car.fill"),
  chartBar: symbol("chart.bar", "bar_chart", "chart.bar.fill"),
  chat: symbol("bubble.left", "chat_bubble", "bubble.left.fill"),
  check: symbol("checkmark", "check"),
  checkCircle: symbol(
    "checkmark.circle",
    "check_circle",
    "checkmark.circle.fill",
  ),
  checkDouble: symbol("checklist.checked", "done_all"),
  chevronDown: symbol("chevron.down", "keyboard_arrow_down"),
  chevronLeft: symbol("chevron.left", "chevron_left"),
  chevronRight: symbol("chevron.right", "chevron_right"),
  chevronUp: symbol("chevron.up", "keyboard_arrow_up"),
  /** A field that opens a list of choices. */
  chevronUpDown: symbol("chevron.up.chevron.down", "unfold_more"),
  /** SF Symbols has no church: the columned building stands for it on iOS. */
  church: symbol("building.columns", "church", "building.columns.fill"),
  clipboardCheck: symbol("list.clipboard", "fact_check", "list.clipboard.fill"),
  clock: symbol("clock", "schedule", "clock.fill"),
  close: symbol("xmark", "close"),
  xCircle: symbol("xmark.circle", "cancel", "xmark.circle.fill"),
  minusCircle: symbol("minus.circle", "do_not_disturb_on", "minus.circle.fill"),
  closeCircle: symbol("xmark.circle", "cancel", "xmark.circle.fill"),
  /** The server did not answer (the phone itself is online). */
  cloudAlert: symbol(
    "exclamationmark.icloud",
    "cloud_alert",
    "exclamationmark.icloud.fill",
  ),
  cloudDownload: symbol("icloud.and.arrow.down", "cloud_download"),
  cloudOff: symbol("icloud.slash", "cloud_off", "icloud.slash.fill"),
  cloudRain: symbol("cloud.rain", "rainy", "cloud.rain.fill"),
  code: symbol("chevron.left.forwardslash.chevron.right", "code"),
  coffee: symbol("cup.and.saucer", "coffee", "cup.and.saucer.fill"),
  compass: symbol("safari", "explore", "safari.fill"),
  construction: symbol("hammer", "construction", "hammer.fill"),
  copy: symbol("doc.on.doc", "content_copy", "doc.on.doc.fill"),
  cross: symbol("cross", "medical_services", "cross.fill"),
  crash: since(
    17,
    symbol("car.side.rear.and.collision.and.car.side.front", "car_crash"),
    "car.side.and.exclamationmark",
  ),
  crown: symbol("crown", "crown", "crown.fill"),
  cube: symbol("cube", "view_in_ar", "cube.fill"),
  droplets: symbol("drop", "water_drop", "drop.fill"),
  ellipsis: symbol("ellipsis", "more_horiz"),
  eye: symbol("eye", "visibility", "eye.fill"),
  eyeOff: symbol("eye.slash", "visibility_off", "eye.slash.fill"),
  fileChart: symbol("chart.bar.doc.horizontal", "analytics"),
  fileCheck: since(
    18,
    symbol("checkmark.seal.text.page", "task", "checkmark.seal.text.page.fill"),
    "checkmark.seal",
    "checkmark.seal.fill",
  ),
  fileText: symbol("doc.text", "description", "doc.text.fill"),
  flag: symbol("flag", "flag", "flag.fill"),
  flood: symbol("cloud.heavyrain", "flood", "cloud.heavyrain.fill"),
  fuel: symbol("fuelpump", "local_gas_station", "fuelpump.fill"),
  gauge: symbol("speedometer", "speed"),
  globe: symbol("globe", "public"),
  goal: symbol("flag.checkered", "sports_score"),
  graduationCap: symbol("graduationcap", "school", "graduationcap.fill"),
  hardDrive: symbol("externaldrive", "hard_drive", "externaldrive.fill"),
  heart: symbol("heart", "favorite", "heart.fill"),
  heartHandshake: symbol(
    "heart.circle",
    "volunteer_activism",
    "heart.circle.fill",
  ),
  helpCircle: symbol("questionmark.circle", "help", "questionmark.circle.fill"),
  hospital: symbol("cross.case", "local_hospital", "cross.case.fill"),
  house: symbol("house", "home", "house.fill"),
  image: symbol("photo", "image", "photo.fill"),
  imagePlus: since(
    17,
    symbol("photo.badge.plus", "add_photo_alternate"),
    "photo.on.rectangle.angled",
  ),
  inbox: symbol("tray", "inbox", "tray.fill"),
  info: symbol("info.circle", "info", "info.circle.fill"),
  key: symbol("key", "key", "key.fill"),
  landmark: symbol(
    "building.columns",
    "account_balance",
    "building.columns.fill",
  ),
  layoutGrid: symbol("square.grid.2x2", "grid_view", "square.grid.2x2.fill"),
  leaf: symbol("leaf", "eco", "leaf.fill"),
  lightbulb: symbol("lightbulb", "lightbulb", "lightbulb.fill"),
  listChecks: symbol("checklist", "checklist"),
  locate: symbol("location", "location_searching", "location.fill"),
  locateFixed: symbol("location.fill", "my_location"),
  lock: symbol("lock", "lock", "lock.fill"),
  logIn: symbol("arrow.right.square", "login", "arrow.right.square.fill"),
  logOut: symbol("rectangle.portrait.and.arrow.right", "logout"),
  mail: symbol("envelope", "mail", "envelope.fill"),
  map: symbol("map", "map", "map.fill"),
  megaphone: symbol("megaphone", "campaign", "megaphone.fill"),
  message: symbol("message", "sms", "message.fill"),
  messages: symbol(
    "bubble.left.and.bubble.right",
    "forum",
    "bubble.left.and.bubble.right.fill",
  ),
  messageText: symbol("text.bubble", "rate_review", "text.bubble.fill"),
  moon: symbol("moon", "dark_mode", "moon.fill"),
  mountain: symbol("mountain.2", "landscape", "mountain.2.fill"),
  navigation: symbol("location.north", "navigation", "location.north.fill"),
  octagonX: symbol("xmark.octagon", "dangerous", "xmark.octagon.fill"),
  palette: symbol("paintpalette", "palette", "paintpalette.fill"),
  parking: symbol(
    "parkingsign.circle",
    "local_parking",
    "parkingsign.circle.fill",
  ),
  pencil: symbol("pencil", "edit"),
  penLine: symbol("square.and.pencil", "edit_square"),
  phone: symbol("phone", "call", "phone.fill"),
  /** Material's "pill" capsule reads as a chain link at icon size. */
  pill: symbol("pills", "medication", "pills.fill"),
  /** "Pick a location", at 18 pt or more; a municipality uses `building`. */
  pin: symbol("mappin", "location_on"),
  police: symbol("light.beacon.max", "local_police", "light.beacon.max.fill"),
  pothole: symbol("road.lanes", "road"),
  pinOff: symbol("mappin.slash", "location_off"),
  pinPlus: symbol("mappin.and.ellipse", "add_location_alt"),
  plus: symbol("plus", "add"),
  refresh: symbol("arrow.triangle.2.circlepath", "sync"),
  rotate: symbol("arrow.clockwise", "refresh"),
  /** Undo, or go back to how it was. */
  rotateCcw: symbol("arrow.counterclockwise", "undo"),
  route: symbol("signpost.right", "route", "signpost.right.fill"),
  /** A length between two points (500 m, route distance). */
  distance: symbol("arrow.left.and.right", "straighten"),
  ruler: symbol("ruler", "straighten", "ruler.fill"),
  scale: symbol("scalemass", "balance", "scalemass.fill"),
  search: symbol("magnifyingglass", "search"),
  send: symbol("paperplane", "send", "paperplane.fill"),
  settings: symbol("gearshape", "settings", "gearshape.fill"),
  share: symbol("square.and.arrow.up", "share"),
  shieldAlert: symbol(
    "exclamationmark.shield",
    "gpp_maybe",
    "exclamationmark.shield.fill",
  ),
  shieldCheck: symbol(
    "checkmark.shield",
    "verified_user",
    "checkmark.shield.fill",
  ),
  shoppingBag: symbol("bag", "shopping_bag", "bag.fill"),
  shoppingBasket: symbol("basket", "shopping_basket", "basket.fill"),
  smartphone: symbol("iphone", "smartphone"),
  sparkles: symbol("sparkles", "auto_awesome"),
  stack: symbol("rectangle.stack", "layers", "rectangle.stack.fill"),
  stamp: symbol("checkmark.seal", "approval", "checkmark.seal.fill"),
  store: since(
    17,
    symbol("storefront", "storefront", "storefront.fill"),
    "bag",
    "bag.fill",
  ),
  sun: symbol("sun.max", "light_mode", "sun.max.fill"),
  tent: symbol("tent", "camping", "tent.fill"),
  thumbsDown: symbol("hand.thumbsdown", "thumb_down", "hand.thumbsdown.fill"),
  thumbsUp: symbol("hand.thumbsup", "thumb_up", "hand.thumbsup.fill"),
  ticket: symbol("ticket", "confirmation_number", "ticket.fill"),
  timer: symbol("timer", "timer"),
  toilet: symbol("toilet", "wc", "toilet.fill"),
  /** Material Symbols has no cone: a road with its lane taken stands for it on Android. */
  trafficCone: symbol("cone", "remove_road", "cone.fill"),
  trafficJam: symbol("car.2", "traffic_jam", "car.2.fill"),
  trail: symbol("figure.hiking", "hiking"),
  trash: symbol("trash", "delete", "trash.fill"),
  trees: symbol("tree", "forest", "tree.fill"),
  trophy: symbol("trophy", "emoji_events", "trophy.fill"),
  user: symbol("person", "person", "person.fill"),
  userPlus: symbol("person.badge.plus", "person_add"),
  users: symbol("person.2", "group", "person.2.fill"),
  userX: symbol("person.crop.circle.badge.xmark", "person_remove"),
  utensils: symbol("fork.knife", "restaurant"),
  verified: symbol("checkmark.seal", "verified", "checkmark.seal.fill"),
  warning: symbol(
    "exclamationmark.triangle",
    "warning",
    "exclamationmark.triangle.fill",
  ),
  waves: symbol("water.waves", "waves"),
  /** Farms and produce: neither set draws wheat. */
  wheat: symbol("carrot", "agriculture", "carrot.fill"),
  wifi: symbol("wifi", "wifi"),
  wifiOff: symbol("wifi.slash", "wifi_off"),
  wrench: symbol(
    "wrench.and.screwdriver",
    "build",
    "wrench.and.screwdriver.fill",
  ),
} as const satisfies Record<string, Entry>;

export type IconName = keyof typeof ICONS;
export type IconEntry = Entry;
