package rutacibao.android.screens

import android.Manifest
import android.content.Context
import android.content.pm.PackageManager
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.animation.animateColorAsState
import androidx.compose.animation.core.animateDpAsState
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.navigationBarsPadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.statusBarsPadding
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.pager.HorizontalPager
import androidx.compose.foundation.pager.rememberPagerState
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.outlined.ArrowForward
import androidx.compose.material.icons.filled.AccountBalance
import androidx.compose.material.icons.filled.Hiking
import androidx.compose.material.icons.filled.Place
import androidx.compose.material.icons.outlined.Lock
import androidx.compose.material3.Icon
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.core.content.ContextCompat
import kotlinx.coroutines.launch
import rutacibao.android.R
import rutacibao.android.design.Ink
import rutacibao.android.design.Mark
import rutacibao.android.design.Metrics
import rutacibao.android.design.Pill
import rutacibao.android.design.Type
import rutacibao.android.design.pressable

private const val PREFS = "ruta_onboarding"
private const val KEY_SEEN = "welcomed"

fun needsOnboarding(context: Context): Boolean =
    !context.getSharedPreferences(PREFS, Context.MODE_PRIVATE).getBoolean(KEY_SEEN, false)

private fun markOnboardingSeen(context: Context) {
    context.getSharedPreferences(PREFS, Context.MODE_PRIVATE).edit().putBoolean(KEY_SEEN, true).apply()
}

/** Prepared 4-step interactive onboarding matching iOS `Welcome.swift`. */
@Composable
fun OnboardingScreen(onDone: () -> Unit) {
    val p = Ink.colors
    val context = LocalContext.current
    val scope = rememberCoroutineScope()
    val pager = rememberPagerState(pageCount = { 4 })

    fun finish() {
        markOnboardingSeen(context)
        onDone()
    }

    val locationPermission = rememberLauncherForActivityResult(ActivityResultContracts.RequestPermission()) {
        finish()
    }

    Column(
        Modifier.fillMaxSize().background(p.paper).statusBarsPadding().navigationBarsPadding(),
        horizontalAlignment = Alignment.CenterHorizontally,
    ) {
        Row(
            Modifier.fillMaxWidth().padding(horizontal = Metrics.gutter, vertical = 10.dp),
            verticalAlignment = Alignment.CenterVertically,
        ) {
            Row(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                repeat(4) { index ->
                    val current = pager.currentPage == index
                    val past = index < pager.currentPage
                    val w by animateDpAsState(if (current) 26.dp else 7.dp, label = "pillW")
                    val color by animateColorAsState(
                        when {
                            current -> p.brand
                            past -> p.brand.copy(alpha = 0.45f)
                            else -> p.line
                        },
                        label = "pillColor",
                    )
                    Box(Modifier.size(width = w, height = 7.dp).clip(CircleShape).background(color))
                }
            }
            Spacer(Modifier.weight(1f))
            if (pager.currentPage < 3) {
                Text(
                    stringResource(R.string.onboarding_skip),
                    style = Type.label.copy(fontSize = 15.sp),
                    color = p.ink2,
                    modifier = Modifier
                        .clip(CircleShape)
                        .pressable { scope.launch { pager.animateScrollToPage(3) } }
                        .padding(horizontal = 10.dp, vertical = 8.dp),
                )
            }
        }

        HorizontalPager(state = pager, modifier = Modifier.weight(1f).fillMaxWidth()) { page ->
            when (page) {
                0 -> OnboardingSlide(
                    title = stringResource(R.string.onboarding_welcome_title),
                    body = stringResource(R.string.onboarding_explore_body),
                ) { Mark(84.dp) }
                1 -> OnboardingSlide(
                    title = stringResource(R.string.onboarding_discover_title),
                    body = stringResource(R.string.onboarding_discover_body),
                ) { Icon(Icons.Filled.Hiking, null, Modifier.size(72.dp), tint = p.brand) }
                2 -> OnboardingSlide(
                    title = stringResource(R.string.onboarding_community_title),
                    body = stringResource(R.string.onboarding_community_body),
                ) { Icon(Icons.Filled.AccountBalance, null, Modifier.size(72.dp), tint = p.brand) }
                else -> OnboardingSlide(
                    title = stringResource(R.string.onboarding_location_title),
                    body = stringResource(R.string.onboarding_location_body),
                    footnote = stringResource(R.string.onboarding_location_privacy),
                ) { Icon(Icons.Filled.Place, null, Modifier.size(84.dp), tint = p.brand) }
            }
        }

        Column(
            Modifier.widthIn(max = 520.dp).fillMaxWidth().padding(horizontal = Metrics.gutter, vertical = 12.dp),
            verticalArrangement = Arrangement.spacedBy(6.dp),
            horizontalAlignment = Alignment.CenterHorizontally,
        ) {
            val isLast = pager.currentPage == 3
            Pill(
                text = stringResource(
                    when (pager.currentPage) {
                        0 -> R.string.onboarding_start
                        3 -> R.string.onboarding_allow_location
                        else -> R.string.common_continue
                    },
                ),
                onClick = {
                    if (isLast) {
                        val granted = ContextCompat.checkSelfPermission(context, Manifest.permission.ACCESS_FINE_LOCATION) == PackageManager.PERMISSION_GRANTED
                        if (granted) finish() else locationPermission.launch(Manifest.permission.ACCESS_FINE_LOCATION)
                    } else {
                        scope.launch { pager.animateScrollToPage(pager.currentPage + 1) }
                    }
                },
                modifier = Modifier.fillMaxWidth(),
                icon = if (!isLast) Icons.AutoMirrored.Outlined.ArrowForward else null,
            )
            if (isLast) {
                Text(
                    stringResource(R.string.onboarding_not_now),
                    style = Type.label.copy(fontSize = 15.5.sp),
                    color = p.ink2,
                    textAlign = TextAlign.Center,
                    modifier = Modifier
                        .fillMaxWidth()
                        .clip(CircleShape)
                        .pressable { finish() }
                        .padding(vertical = 12.dp),
                )
            } else {
                Spacer(Modifier.height(44.dp))
            }
        }
    }
}

@Composable
private fun OnboardingSlide(
    title: String,
    body: String,
    footnote: String? = null,
    stage: @Composable () -> Unit,
) {
    val p = Ink.colors
    Column(
        Modifier.fillMaxSize().widthIn(max = 520.dp).verticalScroll(rememberScrollState()).padding(horizontal = Metrics.gutter),
    ) {
        Box(Modifier.padding(top = 54.dp, bottom = 24.dp)) { stage() }
        Text(title, style = Type.display, color = p.ink, modifier = Modifier.padding(top = 12.dp).semantics { heading() })
        Text(body, style = Type.body, color = p.ink2, modifier = Modifier.padding(top = 10.dp))
        if (footnote != null) {
            Row(Modifier.padding(top = 14.dp), horizontalArrangement = Arrangement.spacedBy(8.dp), verticalAlignment = Alignment.Top) {
                Icon(Icons.Outlined.Lock, null, Modifier.size(15.dp).padding(top = 1.dp), tint = p.brandDeep)
                Text(footnote, style = Type.caption, color = p.ink3)
            }
        }
        Spacer(Modifier.height(12.dp))
    }
}
