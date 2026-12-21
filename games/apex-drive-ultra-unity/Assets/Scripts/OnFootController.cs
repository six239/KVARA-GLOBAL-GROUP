using UnityEngine;

/// <summary>
/// Mobile third-person movement. Connect a fixed joystick's drag events to SetMoveInput
/// and Sprint button pointer down/up events to SetSprinting.
/// Requires a CharacterController and a camera transform.
/// </summary>
[RequireComponent(typeof(CharacterController))]
public class OnFootController : MonoBehaviour
{
    [SerializeField] private Transform cameraTransform;
    [SerializeField] private float walkSpeed = 3.2f;
    [SerializeField] private float sprintSpeed = 5.8f;
    [SerializeField] private float rotationSpeed = 12f;
    [SerializeField] private float gravity = -20f;
    [SerializeField] private Animator animator;

    private CharacterController controller;
    private Vector2 moveInput;
    private bool sprinting;
    private float verticalVelocity;
    private bool controlsEnabled = true;

    private void Awake()
    {
        controller = GetComponent<CharacterController>();
        if (cameraTransform == null && Camera.main != null)
            cameraTransform = Camera.main.transform;
    }

    public void SetMoveInput(Vector2 value)
    {
        moveInput = Vector2.ClampMagnitude(value, 1f);
    }

    // UI joystick adapters can call this overload with x/y values.
    public void SetMoveInputXY(float x, float y) => SetMoveInput(new Vector2(x, y));

    public void SetSprinting(bool value) => sprinting = value;

    public void SetControlsEnabled(bool value)
    {
        controlsEnabled = value;
        if (!value) { moveInput = Vector2.zero; sprinting = false; }
    }

    private void Update()
    {
        if (!controlsEnabled) return;

        Vector3 forward = cameraTransform ? cameraTransform.forward : transform.forward;
        Vector3 right = cameraTransform ? cameraTransform.right : transform.right;
        forward.y = 0f; right.y = 0f;
        forward.Normalize(); right.Normalize();

        Vector3 move = forward * moveInput.y + right * moveInput.x;
        float speed = sprinting ? sprintSpeed : walkSpeed;

        if (move.sqrMagnitude > 0.01f)
        {
            Quaternion target = Quaternion.LookRotation(move, Vector3.up);
            transform.rotation = Quaternion.Slerp(transform.rotation, target, rotationSpeed * Time.deltaTime);
        }

        if (controller.isGrounded && verticalVelocity < 0f) verticalVelocity = -2f;
        verticalVelocity += gravity * Time.deltaTime;
        Vector3 velocity = move.normalized * speed;
        velocity.y = verticalVelocity;
        controller.Move(velocity * Time.deltaTime);

        if (animator)
        {
            animator.SetFloat("MoveSpeed", moveInput.magnitude * (sprinting ? 2f : 1f));
            animator.SetBool("IsSprinting", sprinting && moveInput.sqrMagnitude > 0.01f);
        }
    }
}
