package rutacibao.android.design

import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.outlined.AccountBalance
import androidx.compose.material.icons.outlined.Build
import androidx.compose.material.icons.outlined.Church
import androidx.compose.material.icons.outlined.Business
import androidx.compose.material.icons.outlined.Delete
import androidx.compose.material.icons.outlined.Coffee
import androidx.compose.material.icons.outlined.Dangerous
import androidx.compose.material.icons.outlined.DirectionsBus
import androidx.compose.material.icons.outlined.DirectionsCar
import androidx.compose.material.icons.automirrored.outlined.DirectionsWalk
import androidx.compose.material.icons.outlined.Grass
import androidx.compose.material.icons.outlined.Hotel
import androidx.compose.material.icons.outlined.Lightbulb
import androidx.compose.material.icons.outlined.LocalGasStation
import androidx.compose.material.icons.outlined.LocalHospital
import androidx.compose.material.icons.outlined.Medication
import androidx.compose.material.icons.outlined.PedalBike
import androidx.compose.material.icons.outlined.Park
import androidx.compose.material.icons.outlined.Place
import androidx.compose.material.icons.outlined.Restaurant
import androidx.compose.material.icons.outlined.School
import androidx.compose.material.icons.outlined.ShoppingBasket
import androidx.compose.material.icons.outlined.Warning
import androidx.compose.material.icons.outlined.EmojiEvents
import androidx.compose.material.icons.outlined.Waves
import androidx.compose.material.icons.outlined.WaterDrop
import androidx.compose.material.icons.automirrored.outlined.AltRoute
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.automirrored.filled.AltRoute
import androidx.compose.material.icons.automirrored.filled.DirectionsWalk
import androidx.compose.material.icons.filled.AccountBalance
import androidx.compose.material.icons.filled.Build
import androidx.compose.material.icons.filled.Business
import androidx.compose.material.icons.filled.Church
import androidx.compose.material.icons.filled.Coffee
import androidx.compose.material.icons.filled.Delete
import androidx.compose.material.icons.filled.DirectionsBus
import androidx.compose.material.icons.filled.DirectionsCar
import androidx.compose.material.icons.filled.EmojiEvents
import androidx.compose.material.icons.filled.Grass
import androidx.compose.material.icons.filled.Hotel
import androidx.compose.material.icons.filled.Landscape
import androidx.compose.material.icons.filled.Lightbulb
import androidx.compose.material.icons.filled.LocalGasStation
import androidx.compose.material.icons.filled.LocalHospital
import androidx.compose.material.icons.filled.Medication
import androidx.compose.material.icons.filled.Park
import androidx.compose.material.icons.filled.PedalBike
import androidx.compose.material.icons.filled.Pool
import androidx.compose.material.icons.filled.Restaurant
import androidx.compose.material.icons.filled.School
import androidx.compose.material.icons.filled.ShoppingBasket
import androidx.compose.material.icons.filled.Storefront
import androidx.compose.material.icons.filled.WaterDrop
import androidx.compose.material3.Icon
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.SolidColor
import androidx.compose.ui.graphics.lerp
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.graphics.vector.PathParser
import androidx.compose.ui.unit.dp
import androidx.compose.ui.graphics.vector.ImageVector

/** Lucide names come from the database; map to the nearest Material glyph. */
fun categoryIcon(name: String): ImageVector = when (name) {
    "droplets" -> Icons.Outlined.WaterDrop
    "landmark" -> Icons.Outlined.AccountBalance
    "wrench" -> Icons.Outlined.Build
    "waves" -> Icons.Outlined.Waves
    "utensils" -> Icons.Outlined.Restaurant
    "triangle-alert" -> Icons.Outlined.Warning
    "trees" -> Icons.Outlined.Park
    "shopping-basket" -> Icons.Outlined.ShoppingBasket
    "route" -> Icons.AutoMirrored.Outlined.AltRoute
    "pill" -> Icons.Outlined.Medication
    "octagon-x" -> Icons.Outlined.Dangerous
    "lightbulb" -> Icons.Outlined.Lightbulb
    "graduation-cap" -> Icons.Outlined.School
    "fuel" -> Icons.Outlined.LocalGasStation
    "footprints" -> Icons.AutoMirrored.Outlined.DirectionsWalk
    "cross" -> Icons.Outlined.LocalHospital
    "coffee" -> Icons.Outlined.Coffee
    "cloud-rain" -> CloudRain
    "church" -> Icons.Outlined.Church
    "car" -> Icons.Outlined.DirectionsCar
    "bus" -> Icons.Outlined.DirectionsBus
    "bike" -> Icons.Outlined.PedalBike
    "bed-double" -> Icons.Outlined.Hotel
    "wheat" -> Icons.Outlined.Grass
    "trash-2" -> Icons.Outlined.Delete
    "building-2" -> Icons.Outlined.Business
    "trophy" -> Icons.Outlined.EmojiEvents
    else -> Icons.Outlined.Place
}

/**
 * The filled glyph of a kind of place, for its badge. Null for a kind the app has no glyph for
 * (a category an admin just added), which then shows the plain icon.
 */
fun categoryBadgeIcon(name: String?): ImageVector? = when (name) {
    "waves" -> Icons.Filled.Pool
    "cross" -> Icons.Filled.LocalHospital
    "graduation-cap" -> Icons.Filled.School
    "landmark" -> Icons.Filled.AccountBalance
    "trees" -> Icons.Filled.Park
    "bus" -> Icons.Filled.DirectionsBus
    "trophy" -> Icons.Filled.EmojiEvents
    "church" -> Icons.Filled.Church
    "wheat" -> Icons.Filled.Grass
    "shopping-basket" -> Icons.Filled.ShoppingBasket
    "droplets" -> Icons.Filled.WaterDrop
    "route" -> Icons.AutoMirrored.Filled.AltRoute
    "trash-2" -> Icons.Filled.Delete
    "lightbulb" -> Icons.Filled.Lightbulb
    "store" -> Icons.Filled.Storefront
    "utensils" -> Icons.Filled.Restaurant
    "bed-double" -> Icons.Filled.Hotel
    "pill" -> Icons.Filled.Medication
    "fuel" -> Icons.Filled.LocalGasStation
    "building-2" -> Icons.Filled.Business
    "wrench" -> Icons.Filled.Build
    "car" -> Icons.Filled.DirectionsCar
    "coffee" -> Icons.Filled.Coffee
    "footprints" -> Icons.AutoMirrored.Filled.DirectionsWalk
    "bike" -> Icons.Filled.PedalBike
    "adventure" -> Icons.Filled.Landscape
    else -> null
}

/**
 * A kind's glyph in its own colour on a soft wash of that colour. On the green header a wash of
 * colour disappears, so the tile is white there.
 */
@Composable
fun CategoryBadge(icon: ImageVector, tone: Color, modifier: Modifier = Modifier, size: Dp = 26.dp, onBrand: Boolean = false) {
    val dark = Ink.colors.isDark && !onBrand
    val ink = if (dark) lerp(tone, Color.White, 0.45f) else tone
    val wash = when { onBrand -> Color.White.copy(alpha = 0.94f); dark -> tone.copy(alpha = 0.3f); else -> tone.copy(alpha = 0.14f) }
    Box(modifier.size(size).background(wash, RoundedCornerShape(size * 0.3f)), Alignment.Center) {
        Icon(icon, null, Modifier.size(size * 0.6f), tint = ink)
    }
}

/** Category colours are data (admin-editable hex); fall back to neutral if malformed. */
fun parseCategoryColor(hex: String, fallback: Color): Color = runCatching {
    Color(android.graphics.Color.parseColor(hex))
}.getOrDefault(fallback)

/** Material has no rain cloud; this matches SF Symbols' cloud.rain.fill. */
private val CloudRain: ImageVector by lazy {
    ImageVector.Builder("CloudRain", 24.dp, 24.dp, 24f, 24f).apply {
        addPath(
            PathParser().parsePathString("M6.5 15a4.5 4.5 0 0 1-.4-8.98A6 6 0 0 1 17.6 7.2 4 4 0 0 1 17.5 15z").toNodes(),
            fill = SolidColor(Color.Black),
        )
        addPath(
            PathParser().parsePathString("M7.6 16.5h1.5l-1.7 4.5H5.9zM12.6 16.5h1.5l-1.7 4.5h-1.5zM17.6 16.5h1.5l-1.7 4.5h-1.5z").toNodes(),
            fill = SolidColor(Color.Black),
        )
    }.build()
}
