package rutacibao.android.platform

import android.Manifest
import android.annotation.SuppressLint
import android.content.ActivityNotFoundException
import android.content.Intent
import android.net.Uri
import android.widget.Toast
import android.content.Context
import android.content.pm.PackageManager
import android.location.Location
import android.location.LocationManager
import androidx.core.content.ContextCompat
import com.google.android.gms.maps.model.LatLng
import kotlin.math.cos
import kotlin.math.ln
import rutacibao.android.BuildConfig
import rutacibao.android.R

/** Province centre (packages/shared geo.ts), used before places arrive. */
val ProvinceCenter = LatLng(19.369, -71.296)

/** Google zoom level that shows `meters` across `widthDp` at this latitude. */
fun zoomForMeters(latitude: Double, meters: Double, widthDp: Int): Float {
    val metersPerDp = meters / widthDp.coerceAtLeast(1)
    return (ln(156_543.03 * cos(Math.toRadians(latitude)) / metersPerDp) / ln(2.0)).toFloat()
}

val mapsAvailable: Boolean get() = BuildConfig.HAS_MAPS_KEY

fun hasLocationPermission(context: Context): Boolean =
    ContextCompat.checkSelfPermission(context, Manifest.permission.ACCESS_FINE_LOCATION) == PackageManager.PERMISSION_GRANTED ||
        ContextCompat.checkSelfPermission(context, Manifest.permission.ACCESS_COARSE_LOCATION) == PackageManager.PERMISSION_GRANTED

/** Best last fix across providers; null when nothing is cached or permission is missing. */
@SuppressLint("MissingPermission")
fun lastKnownLocation(context: Context): Location? {
    if (!hasLocationPermission(context)) return null
    val manager = context.getSystemService(Context.LOCATION_SERVICE) as LocationManager
    return runCatching {
        manager.getProviders(true).mapNotNull { manager.getLastKnownLocation(it) }.maxByOrNull { it.time }
    }.getOrNull()
}

/** Let Android resolve the user's preferred map app; devices without one can use the browser. */
fun Context.openMapDestination(latitude: Double, longitude: Double, name: String) {
    val point = "$latitude,$longitude"
    val destination = Uri.parse("geo:$point?q=" + Uri.encode("$point($name)"))
    try {
        startActivity(Intent(Intent.ACTION_VIEW, destination))
    } catch (_: ActivityNotFoundException) {
        val web = Uri.parse("https://www.google.com/maps/dir/").buildUpon()
            .appendQueryParameter("api", "1").appendQueryParameter("destination", point).build()
        try {
            startActivity(Intent(Intent.ACTION_VIEW, web))
        } catch (_: ActivityNotFoundException) {
            Toast.makeText(this, R.string.common_error_title, Toast.LENGTH_SHORT).show()
        }
    }
}
