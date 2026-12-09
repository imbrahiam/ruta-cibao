package rutacibao.android.design

import androidx.annotation.DrawableRes
import androidx.compose.foundation.Image
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.painterResource
import rutacibao.android.R

/** Thumbnails rendered from the iOS SceneKit place models. */
enum class PlaceArtwork(val icon: String, @DrawableRes val drawable: Int, val vividness: Int) {
    Swimming("waves", R.drawable.model_swimming, 3),
    Medical("cross", R.drawable.model_medical, 2),
    School("graduation-cap", R.drawable.model_school, 1),
    Civic("landmark", R.drawable.model_civic, 1),
    Park("trees", R.drawable.model_park, 1),
    Bus("bus", R.drawable.model_bus, 3),
    Sports("trophy", R.drawable.model_sports, 2),
    Church("church", R.drawable.model_church, 3),
    Farm("wheat", R.drawable.model_farm, 1),
    Market("shopping-basket", R.drawable.model_market, 2),
    Water("droplets", R.drawable.model_water, 0),
    Road("route", R.drawable.model_road, 0),
    Trash("trash-2", R.drawable.model_trash, 0),
    Bulb("lightbulb", R.drawable.model_bulb, 0),
    Store("store", R.drawable.model_store, 3),
    Food("utensils", R.drawable.model_food, 2),
    Lodging("bed-double", R.drawable.model_lodging, 1),
    Pharmacy("pill", R.drawable.model_pharmacy, 3),
    Fuel("fuel", R.drawable.model_fuel, 3),
    Buildings("building-2", R.drawable.model_buildings, 2),
    Repair("wrench", R.drawable.model_repair, 0),
    Car("car", R.drawable.model_car, 0),
    Coffee("coffee", R.drawable.model_coffee, 2),
    Hiker("footprints", R.drawable.model_hiker, 2),
    Bike("bike", R.drawable.model_bike, 0),
    Flag("flag", R.drawable.model_flag, 1),
    Adventure("adventure", R.drawable.model_adventure, 3);

    companion object {
        private val byIcon = entries.associateBy { it.icon }
        fun of(icon: String?) = byIcon[icon]
    }
}

@Composable
fun PlaceArtwork.Image(modifier: Modifier) {
    Image(painterResource(drawable), contentDescription = null, modifier = modifier)
}
