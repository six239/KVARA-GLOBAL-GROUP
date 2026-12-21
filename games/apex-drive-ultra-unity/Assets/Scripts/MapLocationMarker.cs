using System.Collections.Generic;
using UnityEngine;
using UnityEngine.Events;

/// <summary>
/// Tap the map after pressing the Mark Location UI button to place a marker.
/// Assign a map camera, map surface collider, and marker prefab in the Inspector.
/// The map surface should be a collider on the map plane.
/// </summary>
public class MapLocationMarker : MonoBehaviour
{
    [SerializeField] private Camera mapCamera;
    [SerializeField] private Collider mapSurface;
    [SerializeField] private GameObject markerPrefab;
    [SerializeField] private int maxMarkers = 20;
    [SerializeField] private LayerMask mapLayerMask = ~0;
    public UnityEvent<Vector3> OnLocationMarked;

    private readonly List<GameObject> markers = new List<GameObject>();
    private bool placingMarker;

    public void ToggleMarkMode() => placingMarker = !placingMarker;
    public void BeginMarkMode() => placingMarker = true;
    public void CancelMarkMode() => placingMarker = false;
    public void ClearMarkers()
    {
        foreach (GameObject marker in markers)
            if (marker) Destroy(marker);
        markers.Clear();
    }

    private void Update()
    {
        if (!placingMarker || !mapCamera || !mapSurface) return;

        if (Input.touchCount > 0)
        {
            Touch touch = Input.GetTouch(0);
            if (touch.phase == TouchPhase.Ended) TryPlace(touch.position);
        }
        else if (Input.GetMouseButtonDown(0))
        {
            TryPlace(Input.mousePosition);
        }
    }

    private void TryPlace(Vector2 screenPosition)
    {
        Ray ray = mapCamera.ScreenPointToRay(screenPosition);
        if (!Physics.Raycast(ray, out RaycastHit hit, 10000f, mapLayerMask)) return;
        if (hit.collider != mapSurface) return;

        if (markers.Count >= maxMarkers)
        {
            GameObject oldest = markers[0];
            markers.RemoveAt(0);
            if (oldest) Destroy(oldest);
        }

        if (markerPrefab)
        {
            GameObject marker = Instantiate(markerPrefab, hit.point, Quaternion.identity, mapSurface.transform);
            markers.Add(marker);
        }

        OnLocationMarked?.Invoke(hit.point);
        placingMarker = false;
    }
}
