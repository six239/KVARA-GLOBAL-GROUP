using UnityEngine;
using UnityEngine.Events;

/// <summary>
/// Basic transmission state and gear selection for a vehicle controller.
/// Connect UI buttons to ShiftUp, ShiftDown, SetAutomatic, and SetManual.
/// A vehicle drivetrain must consume CurrentGear and GearRatio to calculate wheel torque.
/// </summary>
public class TransmissionController : MonoBehaviour
{
    public enum Mode { Automatic, Manual }

    [Header("Transmission")]
    [SerializeField] private Mode mode = Mode.Automatic;
    [SerializeField] private float[] forwardGearRatios = { 3.2f, 2.1f, 1.5f, 1.15f, 0.9f, 0.72f };
    [SerializeField] private float reverseRatio = -3.0f;
    [SerializeField] private float finalDrive = 3.4f;
    [SerializeField] private float upshiftRpm = 6500f;
    [SerializeField] private float downshiftRpm = 2200f;
    [SerializeField] private int currentGear = 1; // -1 reverse, 0 neutral, 1+ forward

    [Header("Runtime input")]
    [SerializeField, Range(0f, 1f)] private float throttle;
    [SerializeField] private float engineRpm = 1000f;
    public UnityEvent<int> OnGearChanged;

    public Mode CurrentMode => mode;
    public int CurrentGear => currentGear;
    public float EngineRpm => engineRpm;
    public float GearRatio
    {
        get
        {
            if (currentGear == -1) return reverseRatio * finalDrive;
            if (currentGear == 0) return 0f;
            int index = Mathf.Clamp(currentGear - 1, 0, forwardGearRatios.Length - 1);
            return forwardGearRatios[index] * finalDrive;
        }
    }

    public void SetThrottle(float value) => throttle = Mathf.Clamp01(value);
    public void SetEngineRpm(float value) => engineRpm = Mathf.Max(0f, value);

    public void SetAutomatic()
    {
        mode = Mode.Automatic;
        if (currentGear <= 0) SetGear(1);
    }

    public void SetManual()
    {
        mode = Mode.Manual;
        if (currentGear <= 0) SetGear(1);
    }

    public void ShiftUp()
    {
        if (mode != Mode.Manual) return;
        SetGear(Mathf.Clamp(currentGear + 1, 1, forwardGearRatios.Length));
    }

    public void ShiftDown()
    {
        if (mode != Mode.Manual) return;
        SetGear(Mathf.Clamp(currentGear - 1, 1, forwardGearRatios.Length));
    }

    public void SelectReverse()
    {
        if (Mathf.Abs(throttle) < 0.05f) SetGear(-1);
    }

    public void SelectNeutral() => SetGear(0);

    public void SelectDrive()
    {
        if (currentGear <= 0) SetGear(1);
    }

    private void Update()
    {
        if (mode != Mode.Automatic || forwardGearRatios == null || forwardGearRatios.Length == 0) return;
        if (currentGear < 1) SetGear(1);

        if (engineRpm >= upshiftRpm && currentGear < forwardGearRatios.Length)
            SetGear(currentGear + 1);
        else if (engineRpm <= downshiftRpm && currentGear > 1)
            SetGear(currentGear - 1);
    }

    private void SetGear(int gear)
    {
        if (currentGear == gear) return;
        currentGear = gear;
        OnGearChanged?.Invoke(currentGear);
    }
}
