package rutacibao.android.design

import androidx.compose.foundation.background
import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ColumnScope
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.RowScope
import androidx.compose.foundation.layout.WindowInsets
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.statusBars
import androidx.compose.foundation.layout.windowInsetsPadding
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.staticCompositionLocalOf
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.draw.drawWithContent
import androidx.compose.ui.graphics.BlendMode
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.CompositingStrategy
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp

val LocalAccountButton = staticCompositionLocalOf<@Composable () -> Unit> { {} }

/**
 * A tab's header, as on iOS (`brandHeader`): the brand pine running under the status bar, with
 * rounded bottom corners. The title (or the map's search) and the account button share the first
 * row; the tab's filters sit under it on the green.
 */
@Composable
fun BrandHeader(modifier: Modifier = Modifier, content: @Composable ColumnScope.() -> Unit) {
    val p = Ink.colors
    Column(
        modifier
            .fillMaxWidth()
            .clip(RoundedCornerShape(bottomStart = 28.dp, bottomEnd = 28.dp))
            .background(p.brand)
            .windowInsetsPadding(WindowInsets.statusBars)
            .padding(top = 6.dp, bottom = 12.dp),
        verticalArrangement = Arrangement.spacedBy(10.dp),
        content = content,
    )
}

/** A root tab's header: its title in white beside the account button, then its filters. */
@Composable
fun RootHeader(title: String, modifier: Modifier = Modifier, filters: (@Composable RowScope.() -> Unit)? = null) {
    BrandHeader(modifier) {
        Row(Modifier.fillMaxWidth().padding(horizontal = Metrics.gutter), verticalAlignment = Alignment.CenterVertically) {
            Text(title, style = Type.display.copy(fontSize = 32.sp), color = Color.White, modifier = Modifier.weight(1f).semantics { heading() })
            LocalAccountButton.current()
        }
        if (filters != null) HeaderFilters(content = filters)
    }
}

val HeaderButtonSize = 48.dp

/** A sideways row of chips on the header that fades at both edges instead of being cut. */
@Composable
fun HeaderFilters(modifier: Modifier = Modifier, content: @Composable RowScope.() -> Unit) {
    Row(
        modifier
            .fillMaxWidth()
            .edgeFade()
            .horizontalScroll(rememberScrollState())
            .padding(PaddingValues(horizontal = Metrics.gutter)),
        horizontalArrangement = Arrangement.spacedBy(8.dp),
        verticalAlignment = Alignment.CenterVertically,
        content = content,
    )
}

/** Fades content out over the last few points at each side, so a scrolling row never ends in a hard cut. */
fun Modifier.edgeFade(width: Float = 20f): Modifier =
    graphicsLayer { compositingStrategy = CompositingStrategy.Offscreen }.drawWithContent {
        drawContent()
        val fade = width.dp.toPx()
        drawRect(Brush.horizontalGradient(0f to Color.Transparent, fade / size.width to Color.Black, 1f - fade / size.width to Color.Black, 1f to Color.Transparent), blendMode = BlendMode.DstIn)
    }
