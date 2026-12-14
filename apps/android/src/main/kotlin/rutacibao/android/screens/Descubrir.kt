package rutacibao.android.screens

import androidx.compose.foundation.Canvas
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.graphics.Path
import androidx.compose.ui.graphics.StrokeCap
import androidx.compose.ui.graphics.StrokeJoin
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.material.icons.outlined.BarChart
import androidx.compose.material.icons.outlined.Straighten
import androidx.compose.runtime.remember
import kotlin.math.cos
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.LazyRow
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.Landscape
import androidx.compose.material.icons.automirrored.outlined.KeyboardArrowRight
import androidx.compose.material.icons.filled.AutoAwesome
import androidx.compose.material.icons.filled.Bed
import androidx.compose.material.icons.filled.Build
import androidx.compose.material.icons.filled.Hiking
import androidx.compose.material.icons.filled.Restaurant
import androidx.compose.material.icons.filled.ShoppingBasket
import androidx.compose.material.icons.outlined.GridView
import androidx.compose.material.icons.outlined.Place
import androidx.compose.material3.Icon
import androidx.compose.material3.Text
import androidx.compose.material3.pulltorefresh.PullToRefreshBox
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.lerp
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.res.pluralStringResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import coil3.compose.AsyncImage
import java.util.Locale
import kotlin.math.min
import rutacibao.android.BuildConfig
import rutacibao.android.R
import rutacibao.android.app.LocalBarClearance
import rutacibao.android.design.*
import rutacibao.api.generated.PlacesCategoriesItem
import rutacibao.api.generated.RoutesBrowseOutput
import rutacibao.data.DiscoverPlace
import rutacibao.presentation.discover.DiscoverViewModel
import rutacibao.presentation.discover.Shelf
import rutacibao.presentation.discover.ShelfId

@Composable
fun discoverViewModel(): DiscoverViewModel {
    val graph = LocalAppGraph.current
    return rootViewModel("discover") { graph.viewModels.discover() }
}

/**
 * The province to browse without the map: a shortcut per kind of place, the eco routes, and
 * shelves of cards for what you would go out for. Every card opens its place on the map.
 */
@Composable
fun DiscoverScreen(onOpenPlace: (String) -> Unit, onOpenRoute: (String) -> Unit, onOpenCategory: (PlacesCategoriesItem) -> Unit) {
    val vm = discoverViewModel()
    val state by vm.state.collectAsStateWithLifecycle()
    Column(Modifier.fillMaxSize().background(Ink.colors.paper)) {
        RootHeader(stringResource(R.string.discover_title)) {
            Chip(stringResource(R.string.discover_all), state.municipalityId == null, { vm.selectMunicipality(null) }, onBrand = true)
            state.municipalities.forEach { town ->
                Chip(town.name, state.municipalityId == town.id, { vm.selectMunicipality(town.id) }, onBrand = true)
            }
        }
        val error = state.error
        when {
            state.loading && state.shelves.isEmpty() && state.routes.isEmpty() -> DiscoverSkeleton()
            error != null && state.shelves.isEmpty() -> ErrorView(error, Modifier.fillMaxSize(), vm::refresh)
            state.isEmpty -> StateView(
                stringResource(R.string.discover_empty), Modifier.fillMaxSize(), icon = Icons.Outlined.GridView,
                message = stringResource(R.string.discover_empty_body),
            )
            else -> PullToRefreshBox(isRefreshing = state.loading, onRefresh = vm::refresh, modifier = Modifier.weight(1f)) {
                LazyColumn(
                    Modifier.fillMaxSize(),
                    contentPadding = PaddingValues(top = 18.dp, bottom = LocalBarClearance.current + 32.dp),
                    verticalArrangement = Arrangement.spacedBy(30.dp),
                ) {
                    if (state.categories.isNotEmpty()) item("categories") { Categories(state.categories, onOpenCategory, Modifier.rise(0)) }
                    if (state.routes.isNotEmpty()) item("routes") { Routes(state.routes, onOpenRoute, Modifier.rise(1)) }
                    state.shelves.forEachIndexed { index, shelf ->
                        item(shelf.id.name) { ShelfRow(shelf, { onOpenPlace(it.slug) }, Modifier.rise(min(index + 2, 5))) }
                    }
                }
            }
        }
    }
}

// ---------------------------------------------------------------- sections

/** A section's title: its glyph in the brand's ink, the title, and a line on what is in it. */
@Composable
private fun SectionTitle(title: String, icon: ImageVector? = null, subtitle: String? = null, tone: Color? = null) {
    val p = Ink.colors
    Column(Modifier.padding(horizontal = Metrics.gutter), verticalArrangement = Arrangement.spacedBy(3.dp)) {
        Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            if (icon != null) CategoryBadge(icon, tone ?: p.brand)
            Text(title, style = Type.title, color = p.ink, modifier = Modifier.semantics { heading() })
        }
        if (subtitle != null) Text(subtitle, style = Type.callout, color = p.ink3)
    }
}

@Composable
private fun Categories(categories: List<PlacesCategoriesItem>, onOpen: (PlacesCategoriesItem) -> Unit, modifier: Modifier = Modifier) {
    Column(modifier, verticalArrangement = Arrangement.spacedBy(12.dp)) {
        SectionTitle(stringResource(R.string.discover_categories))
        LazyRow(contentPadding = PaddingValues(horizontal = Metrics.gutter), horizontalArrangement = Arrangement.spacedBy(6.dp)) {
            items(categories, key = { it.id }) { category -> CategoryTile(category) { onOpen(category) } }
        }
    }
}

/** A kind of place: its glyph on a soft wash of its own colour, and its name. */
@Composable
private fun CategoryTile(category: PlacesCategoriesItem, onClick: () -> Unit) {
    val p = Ink.colors
    val tone = Tint.of(category.color).solid
    Column(
        Modifier.width(80.dp).clip(RoundedCornerShape(14.dp)).pressable(onClick = onClick).semantics(mergeDescendants = true) {}.padding(vertical = 4.dp),
        horizontalAlignment = Alignment.CenterHorizontally,
        verticalArrangement = Arrangement.spacedBy(7.dp),
    ) {
        CategoryBadge(categoryBadgeIcon(category.icon) ?: categoryIcon(category.icon), tone, size = 58.dp)
        Text(
            category.name, style = Type.caption.copy(fontSize = 12.5.sp, fontWeight = FontWeight.Medium), color = p.ink,
            maxLines = 2, textAlign = androidx.compose.ui.text.style.TextAlign.Center,
        )
    }
}

@Composable
private fun Routes(routes: List<RoutesBrowseOutput.Item>, onOpen: (String) -> Unit, modifier: Modifier = Modifier) {
    Column(modifier, verticalArrangement = Arrangement.spacedBy(12.dp)) {
        SectionTitle(stringResource(R.string.discover_routes), Icons.Filled.Landscape, stringResource(R.string.discover_routes_body), Tint.Trail.solid)
        LazyRow(contentPadding = PaddingValues(horizontal = Metrics.gutter), horizontalArrangement = Arrangement.spacedBy(12.dp)) {
            items(routes, key = { it.id }) { route -> RouteCard(route) { onOpen(route.id) } }
        }
    }
}

private val ShelfId.title: Int
    get() = when (this) {
        ShelfId.Todo -> R.string.discover_todo
        ShelfId.Eat -> R.string.discover_eat
        ShelfId.Shop -> R.string.discover_shop
        ShelfId.Stay -> R.string.discover_stay
        ShelfId.Services -> R.string.discover_services
    }

private val ShelfId.icon: ImageVector
    get() = when (this) {
        ShelfId.Todo -> Icons.Filled.AutoAwesome
        ShelfId.Eat -> Icons.Filled.Restaurant
        ShelfId.Shop -> Icons.Filled.ShoppingBasket
        ShelfId.Stay -> Icons.Filled.Bed
        ShelfId.Services -> Icons.Filled.Build
    }

@Composable
private fun ShelfRow(shelf: Shelf, onOpen: (DiscoverPlace) -> Unit, modifier: Modifier = Modifier) {
    Column(modifier, verticalArrangement = Arrangement.spacedBy(12.dp)) {
        SectionTitle(stringResource(shelf.id.title), shelf.id.icon)
        LazyRow(contentPadding = PaddingValues(horizontal = Metrics.gutter), horizontalArrangement = Arrangement.spacedBy(12.dp)) {
            items(shelf.places, key = { it.id }) { place -> DiscoverCard(place) { onOpen(place) } }
        }
    }
}

// ---------------------------------------------------------------- cards

private val referencePhotoCategories = setOf("comedor", "bar", "hospedaje", "colmado", "farmacia")

/** Reference photographs illustrate a category only when a Discover card has no usable place photo. */
@Composable
private fun PlacePicture(place: DiscoverPlace, modifier: Modifier = Modifier, glyph: Int = 34, framed: Boolean = false) {
    val tone = parseCategoryColor(place.categoryColor, Ink.colors.brand)
    val backdrop = if (framed) {
        Modifier.background(
            Brush.linearGradient(
                listOf(lerp(tone, Color.White, 0.08f), lerp(tone, Color.Black, 0.34f)),
            ),
        )
    } else {
        Modifier.background(tone.copy(alpha = 0.14f))
    }
    val realPhoto = place.imageUrl?.takeIf { it.isNotBlank() }
    var realPhotoFailed by remember(place.id, realPhoto) { mutableStateOf(false) }
    val isReference = (realPhoto == null || realPhotoFailed) && place.categoryId in referencePhotoCategories
    val photo = when {
        isReference -> "${BuildConfig.API_ORIGIN.trimEnd('/')}/media/categories/${place.categoryId}.webp"
        realPhotoFailed -> null
        else -> realPhoto
    }
    Box(modifier.then(backdrop), Alignment.Center) {
        Icon(
            categoryIcon(place.categoryIcon),
            null,
            Modifier.size(if (framed) 48.dp else glyph.dp).offset(y = if (framed) (-24).dp else 0.dp),
            tint = if (framed) Color.White.copy(alpha = 0.88f) else tone.copy(alpha = 0.82f),
        )
        if (photo != null) key(place.id, photo, isReference) {
            var loaded by remember { mutableStateOf(false) }
            AsyncImage(
                model = photo, contentDescription = null, contentScale = ContentScale.Crop,
                modifier = Modifier.matchParentSize(),
                onSuccess = { loaded = true },
                onError = { if (!isReference) realPhotoFailed = true },
            )
            if (isReference && loaded) {
                Text(
                    stringResource(R.string.discover_reference_image),
                    modifier = Modifier.align(Alignment.TopStart).padding(if (framed) 10.dp else 3.dp)
                        .background(Color.Black.copy(alpha = 0.75f), RoundedCornerShape(6.dp))
                        .padding(horizontal = 5.dp, vertical = 2.dp),
                    style = Type.caption, color = Color.White,
                )
            }
        }
    }
}

/** The kind of place beside the other place details. */
@Composable
private fun KindChip(place: DiscoverPlace, modifier: Modifier = Modifier) {
    val p = Ink.colors
    Row(
        modifier,
        verticalAlignment = Alignment.CenterVertically,
        horizontalArrangement = Arrangement.spacedBy(5.dp),
    ) {
        Icon(categoryIcon(place.categoryIcon), null, Modifier.size(12.dp), tint = parseCategoryColor(place.categoryColor, p.brand))
        Text(place.categoryName, style = Type.caption.copy(fontSize = 12.5.sp, fontWeight = FontWeight.SemiBold), color = p.ink2, maxLines = 1)
    }
}

@Composable
private fun DiscoverCard(place: DiscoverPlace, onClick: () -> Unit) {
    val tone = parseCategoryColor(place.categoryColor, Ink.colors.brand)
    val shape = RoundedCornerShape(22.dp)
    Box(
        Modifier.size(238.dp, 244.dp).clip(shape)
            .pressable(scale = 0.98f, onClick = onClick)
            .semantics(mergeDescendants = true) {},
    ) {
        PlacePicture(place, Modifier.matchParentSize(), framed = true)
        Box(
            Modifier.matchParentSize().background(
                Brush.verticalGradient(
                    0.28f to Color.Transparent,
                    0.56f to Color.Black.copy(alpha = 0.34f),
                    0.82f to Color.Black.copy(alpha = 0.70f),
                    1.0f to Color.Black.copy(alpha = 0.88f),
                ),
            ),
        )
        Column(
            Modifier.align(Alignment.BottomStart).padding(16.dp),
            verticalArrangement = Arrangement.spacedBy(4.dp),
        ) {
            Text(place.name, style = Type.heading.copy(fontSize = 17.5.sp), color = Color.White, maxLines = 2)
            Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(5.dp)) {
                Icon(categoryIcon(place.categoryIcon), null, Modifier.size(12.dp), tint = lerp(tone, Color.White, 0.45f))
                Text(place.categoryName, style = Type.caption.copy(fontSize = 13.sp, fontWeight = FontWeight.SemiBold), color = Color.White.copy(alpha = 0.92f), maxLines = 1)
            }
            Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(4.dp)) {
                Icon(Icons.Outlined.Place, null, Modifier.size(13.dp), tint = Color.White.copy(alpha = 0.76f))
                Text(place.municipalityName, style = Type.caption.copy(fontSize = 12.5.sp, fontWeight = FontWeight.Medium), color = Color.White.copy(alpha = 0.76f), maxLines = 1)
            }
        }
        Box(
            Modifier.matchParentSize().border(
                1.dp,
                Brush.verticalGradient(listOf(Color.White.copy(alpha = 0.28f), Color.White.copy(alpha = 0.08f))),
                shape,
            ),
        )
    }
}

@Composable
private fun RoutesBrowseOutput.Item.difficultyTitle(): String = stringResource(
    when (difficulty) {
        RoutesBrowseOutput.Item.Difficulty.Easy -> R.string.discover_difficulty_easy
        RoutesBrowseOutput.Item.Difficulty.Moderate -> R.string.discover_difficulty_moderate
        RoutesBrowseOutput.Item.Difficulty.Hard -> R.string.discover_difficulty_hard
    },
)

private val RoutesBrowseOutput.Item.difficultyTint: Color
    @Composable get() = when (difficulty) {
        RoutesBrowseOutput.Item.Difficulty.Easy -> Ink.colors.success
        RoutesBrowseOutput.Item.Difficulty.Moderate -> Color(0xFFA9740F)
        RoutesBrowseOutput.Item.Difficulty.Hard -> Color(0xFFC0623A)
    }

/** An eco route: its own trace on a wash of the trail colour, then its name and facts. */
@Composable
private fun RouteCard(route: RoutesBrowseOutput.Item, onClick: () -> Unit) {
    val p = Ink.colors
    val minutes = stringResource(R.string.discover_minutes, route.durationMinutes.toInt().toString())
    val km = stringResource(R.string.discover_km, String.format(Locale.forLanguageTag("es-DO"), "%.1f", route.distanceMeters / 1000))
    val shape = RoundedCornerShape(16.dp)
    val trail = Tint.Trail.solid
    val ink = if (p.isDark) lerp(trail, Color.White, 0.45f) else trail
    Column(Modifier.width(260.dp).height(206.dp).clip(shape).background(p.card).border(1.dp, p.line, shape).pressable(onClick = onClick)) {
        RouteTrace(
            remember(route.id) { route.path.map { Offset(it.lng.toFloat(), it.lat.toFloat()) } }, ink, p.card,
            Modifier.fillMaxWidth().height(92.dp).background(trail.copy(alpha = if (p.isDark) 0.3f else 0.14f)).padding(horizontal = 22.dp, vertical = 16.dp),
        )
        Column(Modifier.padding(horizontal = 16.dp, vertical = 14.dp), verticalArrangement = Arrangement.spacedBy(6.dp)) {
            Text(route.name, style = Type.heading, color = p.ink, maxLines = 2, overflow = TextOverflow.Ellipsis)
            Facts(listOf(Fact(route.difficultyTitle(), Icons.Outlined.BarChart), Fact.time(minutes), Fact(km, Icons.Outlined.Straighten)), Type.caption, p.ink2)
            Facts(listOf(Fact.town(route.municipalityName)), Type.caption, p.ink3)
        }
    }
}

/**
 * A route's own shape, drawn small: the line it follows on the map fitted to the frame, a ring
 * where it starts and a filled mark where it ends. Points are longitude and latitude, as x and y.
 */
@Composable
private fun RouteTrace(points: List<Offset>, color: Color, paper: Color, modifier: Modifier = Modifier) {
    Canvas(modifier.clearAndSetSemantics {}) {
        if (points.size < 2) return@Canvas
        // A long path is thinned first; at this size a few dozen points draw the same line.
        val step = maxOf(1, points.size / 160)
        val thin = points.filterIndexed { index, _ -> index % step == 0 || index == points.lastIndex }
        val west = thin.minOf { it.x }; val east = thin.maxOf { it.x }
        val south = thin.minOf { it.y }; val north = thin.maxOf { it.y }
        // A degree of longitude is shorter than one of latitude away from the equator.
        val squash = cos(Math.toRadians(((south + north) / 2).toDouble())).toFloat()
        val inset = 6.dp.toPx()
        val width = maxOf((east - west) * squash, 1e-9f); val height = maxOf(north - south, 1e-9f)
        val scale = minOf((size.width - inset * 2) / width, (size.height - inset * 2) / height)
        val left = size.width / 2 - width * scale / 2; val top = size.height / 2 - height * scale / 2
        val line = thin.map { Offset(left + (it.x - west) * squash * scale, top + (north - it.y) * scale) }
        val path = Path().apply { moveTo(line.first().x, line.first().y); line.drop(1).forEach { lineTo(it.x, it.y) } }
        drawPath(path, color, style = Stroke(3.dp.toPx(), cap = StrokeCap.Round, join = StrokeJoin.Round))
        drawCircle(paper, 4.5.dp.toPx(), line.first())
        drawCircle(color, 4.5.dp.toPx(), line.first(), style = Stroke(2.5.dp.toPx()))
        drawCircle(color, 6.dp.toPx(), line.last())
    }
}

/** Every place of one kind, as a list of cards. */
@Composable
fun DiscoverCategoryScreen(categoryId: String, onBack: () -> Unit, onOpenPlace: (String) -> Unit) {
    val vm = discoverViewModel()
    val state by vm.state.collectAsStateWithLifecycle()
    val category = state.categories.firstOrNull { it.id == categoryId }
    val p = Ink.colors
    LaunchedEffect(category?.id) { category?.let(vm::openCategory) }
    DisposableEffect(Unit) { onDispose { vm.closeCategory() } }
    val places = if (state.category?.id == categoryId) state.categoryPlaces else null
    Column(Modifier.fillMaxSize().background(p.paper)) {
        TopRow(category?.name.orEmpty(), onBack)
        if (places == null) {
            CategorySkeleton()
        } else if (places.isEmpty()) {
            StateView(
                stringResource(R.string.discover_empty), Modifier.fillMaxWidth().height(300.dp),
                icon = category?.let { categoryIcon(it.icon) }, message = stringResource(R.string.discover_empty_body),
            )
        } else {
            LazyColumn(
                Modifier.fillMaxSize(),
                contentPadding = PaddingValues(horizontal = Metrics.gutter, vertical = 12.dp),
                verticalArrangement = Arrangement.spacedBy(12.dp),
            ) {
                item { Text(pluralStringResource(R.plurals.discover_count, places.size, places.size), style = Type.callout, color = p.ink3) }
                items(places, key = { it.id }) { place ->
                    Row(
                        Modifier.fillMaxWidth().clip(RoundedCornerShape(20.dp)).background(p.card)
                            .border(1.dp, p.line, RoundedCornerShape(20.dp))
                            .pressable(scale = 0.98f) { onOpenPlace(place.slug) }.semantics(mergeDescendants = true) {}.padding(10.dp),
                        verticalAlignment = Alignment.CenterVertically,
                        horizontalArrangement = Arrangement.spacedBy(14.dp),
                    ) {
                        PlacePicture(place, Modifier.size(84.dp).clip(RoundedCornerShape(12.dp)), glyph = 28)
                        Column(Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(4.dp)) {
                            Text(place.name, style = Type.bodyStrong, color = p.ink, maxLines = 2)
                            KindChip(place)
                            Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(4.dp)) {
                                Icon(Icons.Outlined.Place, null, Modifier.size(14.dp), tint = p.ink3)
                                Text(place.municipalityName, style = Type.callout.copy(fontSize = 13.sp, fontWeight = FontWeight.Medium), color = p.ink3, maxLines = 1)
                            }
                        }
                        Icon(Icons.AutoMirrored.Outlined.KeyboardArrowRight, null, Modifier.size(18.dp), tint = p.ink4)
                    }
                }
            }
        }
    }
}

// ---------------------------------------------------------------- loading

/** The page as it will land: the shortcuts, two route cards and a shelf, under their real titles. */
@Composable
private fun DiscoverSkeleton() {
    Column(Modifier.fillMaxSize().padding(top = 18.dp), verticalArrangement = Arrangement.spacedBy(30.dp)) {
        Column(verticalArrangement = Arrangement.spacedBy(12.dp)) {
            SectionTitle(stringResource(R.string.discover_categories))
            Skeleton {
                Row(Modifier.padding(horizontal = Metrics.gutter), horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                    repeat(6) {
                        Column(Modifier.width(80.dp).padding(vertical = 4.dp), horizontalAlignment = Alignment.CenterHorizontally, verticalArrangement = Arrangement.spacedBy(7.dp)) {
                            Bone(Modifier.size(58.dp))
                            Box(Modifier.height(32.dp)) { BoneLine(50.dp, lineHeight = 15.dp, barHeight = 9.dp) }
                        }
                    }
                }
            }
        }
        Column(verticalArrangement = Arrangement.spacedBy(12.dp)) {
            SectionTitle(stringResource(R.string.discover_routes), Icons.Filled.Landscape, stringResource(R.string.discover_routes_body), Tint.Trail.solid)
            Skeleton {
                Row(Modifier.padding(horizontal = Metrics.gutter), horizontalArrangement = Arrangement.spacedBy(12.dp)) {
                    repeat(2) {
                        Box(Modifier.size(260.dp, 146.dp)) {
                            Bone(Modifier.matchParentSize(), RoundedCornerShape(22.dp))
                            Column(Modifier.align(Alignment.BottomStart).padding(16.dp), verticalArrangement = Arrangement.spacedBy(5.dp)) {
                                Box(Modifier.size(164.dp, 13.dp).background(Ink.colors.paper2, CircleShape))
                                Box(Modifier.size(142.dp, 10.dp).background(Ink.colors.paper2, CircleShape))
                                Box(Modifier.size(96.dp, 10.dp).background(Ink.colors.paper2, CircleShape))
                            }
                        }
                    }
                }
            }
        }
        Column(verticalArrangement = Arrangement.spacedBy(12.dp)) {
            SectionTitle(stringResource(R.string.discover_todo))
            Skeleton {
                Row(Modifier.padding(horizontal = Metrics.gutter), horizontalArrangement = Arrangement.spacedBy(12.dp)) {
                    repeat(2) {
                        Box(Modifier.size(238.dp, 244.dp)) {
                            Bone(Modifier.matchParentSize(), RoundedCornerShape(22.dp))
                            Column(Modifier.align(Alignment.BottomStart).padding(16.dp), verticalArrangement = Arrangement.spacedBy(5.dp)) {
                                Box(Modifier.size(160.dp, 13.dp).background(Ink.colors.paper2, CircleShape))
                                Box(Modifier.size(94.dp, 10.dp).background(Ink.colors.paper2, CircleShape))
                                Box(Modifier.size(82.dp, 10.dp).background(Ink.colors.paper2, CircleShape))
                            }
                        }
                    }
                }
            }
        }
    }
}

/** A category's list on its way: cards with the picture and two lines. */
@Composable
private fun CategorySkeleton() {
    Skeleton {
        Column(Modifier.padding(horizontal = Metrics.gutter, vertical = 12.dp), verticalArrangement = Arrangement.spacedBy(12.dp)) {
            BoneLine(90.dp, lineHeight = 18.dp, barHeight = 11.dp)
            repeat(4) {
                Row(
                    Modifier.fillMaxWidth().clip(RoundedCornerShape(Metrics.radiusCard)).background(Ink.colors.paper2).padding(10.dp),
                    verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(14.dp),
                ) {
                    Bone(Modifier.size(84.dp), RoundedCornerShape(14.dp))
                    Column(Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(4.dp)) {
                        BoneLine(170.dp)
                        BoneLine(96.dp, lineHeight = 18.dp, barHeight = 11.dp)
                    }
                }
            }
        }
    }
}
