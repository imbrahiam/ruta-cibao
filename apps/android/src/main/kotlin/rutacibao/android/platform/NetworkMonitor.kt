package rutacibao.android.platform

import android.content.Context
import android.net.ConnectivityManager
import android.net.Network
import android.net.NetworkCapabilities
import android.net.NetworkRequest
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.navigationBarsPadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.statusBarsPadding
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.outlined.ErrorOutline
import androidx.compose.material.icons.outlined.Refresh
import androidx.compose.material.icons.outlined.WifiOff
import androidx.compose.material3.Icon
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch
import rutacibao.android.R
import rutacibao.android.design.Ink
import rutacibao.android.design.Metrics
import rutacibao.android.design.Pill
import rutacibao.android.design.Type

private fun Context.hasActiveInternet(): Boolean {
    val cm = getSystemService(Context.CONNECTIVITY_SERVICE) as? ConnectivityManager ?: return true
    val active = cm.activeNetwork ?: return false
    val caps = cm.getNetworkCapabilities(active) ?: return false
    return caps.hasCapability(NetworkCapabilities.NET_CAPABILITY_INTERNET) &&
        caps.hasCapability(NetworkCapabilities.NET_CAPABILITY_VALIDATED)
}

/**
 * Observes live device internet availability so the app refuses to mount its shell while offline
 * and immediately transitions in once connectivity returns.
 */
@Composable
fun rememberIsOnline(): Pair<Boolean, () -> Boolean> {
    val context = LocalContext.current
    var online by remember { mutableStateOf(context.hasActiveInternet()) }

    DisposableEffect(context) {
        val cm = context.getSystemService(Context.CONNECTIVITY_SERVICE) as? ConnectivityManager
        if (cm == null) return@DisposableEffect onDispose {}
        val callback = object : ConnectivityManager.NetworkCallback() {
            override fun onAvailable(network: Network) {
                online = context.hasActiveInternet()
            }

            override fun onCapabilitiesChanged(network: Network, networkCapabilities: NetworkCapabilities) {
                online = networkCapabilities.hasCapability(NetworkCapabilities.NET_CAPABILITY_INTERNET) &&
                    networkCapabilities.hasCapability(NetworkCapabilities.NET_CAPABILITY_VALIDATED)
            }

            override fun onLost(network: Network) {
                online = context.hasActiveInternet()
            }
        }
        val request = NetworkRequest.Builder()
            .addCapability(NetworkCapabilities.NET_CAPABILITY_INTERNET)
            .build()
        runCatching { cm.registerNetworkCallback(request, callback) }
        onDispose { runCatching { cm.unregisterNetworkCallback(callback) } }
    }

    return online to {
        val now = context.hasActiveInternet()
        online = now
        now
    }
}

/** Full-screen connectivity gate matching iOS `OfflineGateView`. */
@Composable
fun OfflineGateScreen(onCheckConnection: () -> Boolean) {
    val p = Ink.colors
    val scope = rememberCoroutineScope()
    var checking by remember { mutableStateOf(false) }
    var retryFailed by remember { mutableStateOf(false) }
    Box(Modifier.fillMaxSize().background(p.paper)) {
        Column(
            Modifier.fillMaxSize().statusBarsPadding().navigationBarsPadding(),
            horizontalAlignment = Alignment.CenterHorizontally,
        ) {
            Column(
                Modifier.weight(1f).widthIn(max = 520.dp).verticalScroll(rememberScrollState()).padding(horizontal = Metrics.gutter),
                horizontalAlignment = Alignment.CenterHorizontally,
            ) {
                Icon(Icons.Outlined.WifiOff, null, Modifier.padding(top = 96.dp, bottom = 14.dp).size(36.dp), tint = p.ink2)
                Text(
                    stringResource(R.string.offline_gate_title),
                    style = Type.display,
                    color = p.ink,
                    textAlign = TextAlign.Center,
                    modifier = Modifier.padding(top = 8.dp).semantics { heading() },
                )
                Text(
                    stringResource(R.string.offline_gate_body),
                    style = Type.body,
                    color = p.ink2,
                    textAlign = TextAlign.Center,
                    modifier = Modifier.padding(top = 10.dp, start = 8.dp, end = 8.dp),
                )

                Text(stringResource(R.string.offline_gate_check_auto), style = Type.callout, color = p.ink3, textAlign = TextAlign.Center, modifier = Modifier.padding(top = 14.dp))
            }

            Column(
                Modifier.widthIn(max = 520.dp).fillMaxWidth().padding(horizontal = Metrics.gutter, vertical = 14.dp),
                horizontalAlignment = Alignment.CenterHorizontally,
                verticalArrangement = Arrangement.spacedBy(10.dp),
            ) {
                if (retryFailed) {
                    Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                        Icon(Icons.Outlined.ErrorOutline, null, Modifier.size(16.dp), tint = p.warning)
                        Text(stringResource(R.string.offline_gate_still_offline), style = Type.callout, color = p.warning)
                    }
                }
                Pill(
                    text = stringResource(if (checking) R.string.offline_gate_checking else R.string.common_retry),
                    onClick = {
                        if (checking) return@Pill
                        scope.launch {
                            checking = true
                            retryFailed = false
                            delay(420)
                            val ok = onCheckConnection()
                            checking = false
                            if (!ok) retryFailed = true
                        }
                    },
                    modifier = Modifier.fillMaxWidth(),
                    busy = checking,
                    icon = Icons.Outlined.Refresh,
                )
            }
        }
    }
}
